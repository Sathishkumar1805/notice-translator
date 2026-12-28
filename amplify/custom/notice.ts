import { fileURLToPath } from 'node:url';
import { Duration, RemovalPolicy, Stack } from 'aws-cdk-lib';
import * as apigw from 'aws-cdk-lib/aws-apigateway';
import * as bedrock from 'aws-cdk-lib/aws-bedrock';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as sfn from 'aws-cdk-lib/aws-stepfunctions';
import * as wafv2 from 'aws-cdk-lib/aws-wafv2';
import { Construct } from 'constructs';
import { PII_TYPES } from '../../shared/mask';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export interface NoticeProps {
  appOrigin: string;
  modelId: string;
}

export class NoticeService extends Construct {
  readonly api: apigw.RestApi;
  readonly functions: NodejsFunction[] = [];
  readonly stateMachine: sfn.StateMachine;

  constructor(scope: Construct, id: string, { appOrigin, modelId }: NoticeProps) {
    super(scope, id);
    const stack = Stack.of(this);

    const bucket = new s3.Bucket(this, 'Uploads', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      lifecycleRules: [{ expiration: Duration.days(1), abortIncompleteMultipartUploadAfter: Duration.days(1) }],
      cors: [{ allowedOrigins: [appOrigin], allowedMethods: [s3.HttpMethods.POST], allowedHeaders: ['*'] }],
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    const table = new dynamodb.Table(this, 'Jobs', {
      partitionKey: { name: 'jobId', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      encryption: dynamodb.TableEncryption.AWS_MANAGED,
      timeToLiveAttribute: 'expiresAt',
      removalPolicy: RemovalPolicy.DESTROY,
    });

    const guardrail = (name: string, props: Partial<bedrock.CfnGuardrailProps>) => {
      const resource = new bedrock.CfnGuardrail(this, name, {
        name: `${name}-${this.node.addr.slice(-12)}`,
        blockedInputMessaging: 'This content could not be processed.',
        blockedOutputsMessaging: 'This content could not be processed.',
        ...props,
      });
      const version = new bedrock.CfnGuardrailVersion(this, `${name}Version`, { guardrailIdentifier: resource.attrGuardrailId });
      return { id: resource.attrGuardrailId, arn: resource.attrGuardrailArn, version: version.attrVersion };
    };
    const piiGuardrail = guardrail('Pii', {
      sensitiveInformationPolicyConfig: {
        piiEntitiesConfig: PII_TYPES.map((type) => ({ type, action: 'ANONYMIZE', inputAction: 'ANONYMIZE', inputEnabled: true })),
      },
    });
    const modelGuardrail = guardrail('Model', {
      contentPolicyConfig: { filtersConfig: [{ type: 'PROMPT_ATTACK', inputStrength: 'HIGH', outputStrength: 'NONE' }] },
    });

    const fn = (
      name: string,
      file: string,
      environment: Record<string, string>,
      seconds = 30,
      { memorySize = 512, nodeModules }: { memorySize?: number; nodeModules?: string[] } = {},
    ) => {
      const logGroup = new logs.LogGroup(this, `${name}Logs`, {
        retention: logs.RetentionDays.ONE_WEEK,
        removalPolicy: RemovalPolicy.DESTROY,
      });
      const f = new NodejsFunction(this, name, {
        entry: path(`../functions/${file}.ts`),
        runtime: lambda.Runtime.NODEJS_22_X,
        architecture: lambda.Architecture.ARM_64,
        memorySize,
        timeout: Duration.seconds(seconds),
        logGroup,
        environment,
        bundling: {
          format: OutputFormat.ESM,
          nodeModules,
          minify: true,
          mainFields: ['module', 'main'],
          banner: "import{createRequire as bannerRequire}from'module';const require=bannerRequire(import.meta.url);",
        },
      });
      this.functions.push(f);
      return f;
    };
    const allow = (f: lambda.IFunction, actions: string[], resources: string[]) =>
      f.addToRolePolicy(new iam.PolicyStatement({ actions, resources }));
    const tableEnv = { TABLE_NAME: table.tableName };
    const jobAccess = (f: lambda.IFunction, actions = ['dynamodb:GetItem', 'dynamodb:UpdateItem']) => allow(f, actions, [table.tableArn]);
    const uploads = bucket.arnForObjects('uploads/*');

    const validate = fn('Validate', 'validate', { ...tableEnv, BUCKET_NAME: bucket.bucketName });
    jobAccess(validate, ['dynamodb:GetItem']);
    allow(validate, ['s3:GetObject'], [uploads]);

    // Text is read inside the function, so it needs more memory and time, and its libraries unbundled.
    const ocr = fn('Ocr', 'ocr', { ...tableEnv, BUCKET_NAME: bucket.bucketName }, 120, {
      memorySize: 2048,
      nodeModules: ['tesseract.js', 'pdfjs-dist', '@tesseract.js-data/eng', 'jimp'],
    });
    jobAccess(ocr, ['dynamodb:UpdateItem']);
    allow(ocr, ['s3:GetObject'], [uploads]);

    const mask = fn('Mask', 'mask', { ...tableEnv, PII_GUARDRAIL_ID: piiGuardrail.id, PII_GUARDRAIL_VERSION: piiGuardrail.version }, 60);
    jobAccess(mask);
    allow(mask, ['bedrock:ApplyGuardrail'], [piiGuardrail.arn]);

    const summarize = fn('Summarize', 'summarize', {
      ...tableEnv, MODEL_ID: modelId, GUARDRAIL_ID: modelGuardrail.id, GUARDRAIL_VERSION: modelGuardrail.version,
    }, 90);
    jobAccess(summarize);
    // A US inference profile can route to any of these Regions.
    const foundationModel = modelId.replace(/^(us|global)\./, '');
    const modelArns = [
      `arn:aws:bedrock:${stack.region}:${stack.account}:inference-profile/${modelId}`,
      ...['us-east-1', 'us-east-2', 'us-west-2'].map((r) => `arn:aws:bedrock:${r}::foundation-model/${foundationModel}`),
    ];
    allow(summarize, ['bedrock:InvokeModel'], modelArns);
    allow(summarize, ['bedrock:ApplyGuardrail'], [modelGuardrail.arn]);

    // Evaluate also has the model read the finished summary against the letter once.
    const evaluate = fn('Evaluate', 'evaluate', {
      ...tableEnv, MODEL_ID: modelId, GUARDRAIL_ID: modelGuardrail.id, GUARDRAIL_VERSION: modelGuardrail.version,
    }, 90);
    jobAccess(evaluate);
    allow(evaluate, ['bedrock:InvokeModel'], modelArns);
    allow(evaluate, ['bedrock:ApplyGuardrail'], [modelGuardrail.arn]);
    const fail = fn('Fail', 'fail', tableEnv);
    jobAccess(fail);

    this.stateMachine = new sfn.StateMachine(this, 'Pipeline', {
      definitionBody: sfn.DefinitionBody.fromFile(path('../statemachine/notice.asl.json')),
      definitionSubstitutions: {
        ValidateArn: validate.functionArn, OcrArn: ocr.functionArn,
        MaskArn: mask.functionArn, SummarizeArn: summarize.functionArn, EvaluateArn: evaluate.functionArn, FailArn: fail.functionArn,
      },
    });
    for (const f of [validate, ocr, mask, summarize, evaluate, fail]) f.grantInvoke(this.stateMachine);
    const apiFn = fn('ApiHandler', 'api', {
      ...tableEnv, BUCKET_NAME: bucket.bucketName, APP_ORIGIN: appOrigin, STATE_MACHINE_ARN: this.stateMachine.stateMachineArn,
    }, 10);
    jobAccess(apiFn, ['dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:UpdateItem']);
    allow(apiFn, ['s3:PutObject'], [uploads]);
    this.stateMachine.grantStartExecution(apiFn);

    // "Try to fool the checks": one second reading of a deliberately wrong summary.
    const tryFn = fn('Try', 'try', {
      ...tableEnv, APP_ORIGIN: appOrigin, MODEL_ID: modelId, GUARDRAIL_ID: modelGuardrail.id, GUARDRAIL_VERSION: modelGuardrail.version,
    }, 29);
    jobAccess(tryFn);
    allow(tryFn, ['bedrock:InvokeModel'], modelArns);
    allow(tryFn, ['bedrock:ApplyGuardrail'], [modelGuardrail.arn]);

    this.api = new apigw.RestApi(this, 'Api', {
      restApiName: `notice-${this.node.addr.slice(-8)}`,
      cloudWatchRole: false,
      deployOptions: { stageName: 'prod', throttlingRateLimit: 10, throttlingBurstLimit: 20 },
      defaultCorsPreflightOptions: { allowOrigins: [appOrigin], allowMethods: ['GET', 'POST'], allowHeaders: ['Content-Type'] },
    });
    const responses = { Default4xx: apigw.ResponseType.DEFAULT_4XX, Default5xx: apigw.ResponseType.DEFAULT_5XX, Waf: apigw.ResponseType.WAF_FILTERED };
    for (const [name, type] of Object.entries(responses))
      this.api.addGatewayResponse(name, { type, responseHeaders: { 'Access-Control-Allow-Origin': `'${appOrigin}'` } });
    const integration = new apigw.LambdaIntegration(apiFn);
    const jobs = this.api.root.addResource('jobs');
    jobs.addMethod('POST', integration);
    const job = jobs.addResource('{id}');
    job.addMethod('GET', integration);
    job.addResource('start').addMethod('POST', integration);
    job.addResource('try').addMethod('POST', new apigw.LambdaIntegration(tryFn));
    this.api.addUsagePlan('Plan', {
      throttle: { rateLimit: 10, burstLimit: 20 },
      quota: { limit: 10_000, period: apigw.Period.DAY },
      apiStages: [{ stage: this.api.deploymentStage }],
    });

    const acl = new wafv2.CfnWebACL(this, 'WebAcl', {
      scope: 'REGIONAL',
      defaultAction: { allow: {} },
      visibilityConfig: { cloudWatchMetricsEnabled: true, metricName: 'NoticeApi', sampledRequestsEnabled: false },
      rules: [{
        name: 'RatePerIp',
        priority: 0,
        action: { block: {} },
        // Per source IP, over 5 minutes. One notice takes about 30 requests.
        statement: { rateBasedStatement: { limit: 300, aggregateKeyType: 'IP' } },
        visibilityConfig: { cloudWatchMetricsEnabled: true, metricName: 'RatePerIp', sampledRequestsEnabled: false },
      }],
    });
    new wafv2.CfnWebACLAssociation(this, 'WebAclLink', { webAclArn: acl.attrArn, resourceArn: this.api.deploymentStage.stageArn });
  }
}
