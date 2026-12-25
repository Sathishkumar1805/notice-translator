import { Duration } from 'aws-cdk-lib';
import * as budgets from 'aws-cdk-lib/aws-budgets';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import { SnsAction } from 'aws-cdk-lib/aws-cloudwatch-actions';
import type { IFunction } from 'aws-cdk-lib/aws-lambda';
import * as sns from 'aws-cdk-lib/aws-sns';
import { EmailSubscription } from 'aws-cdk-lib/aws-sns-subscriptions';
import type { StateMachine } from 'aws-cdk-lib/aws-stepfunctions';
import { Construct } from 'constructs';

export interface OpsProps {
  functions: IFunction[];
  stateMachine: StateMachine;
  alertEmail?: string;
}

export class Ops extends Construct {
  constructor(scope: Construct, id: string, { functions, stateMachine, alertEmail }: OpsProps) {
    super(scope, id);
    const topic = new sns.Topic(this, 'Alarms');
    if (alertEmail) topic.addSubscription(new EmailSubscription(alertEmail));

    const alarm = (name: string, metric: cloudwatch.IMetric) =>
      new cloudwatch.Alarm(this, name, {
        metric, threshold: 1, evaluationPeriods: 1, treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(new SnsAction(topic));
    const period = Duration.minutes(5);
    // One alarm over all functions keeps within the free alarm allowance.
    alarm('LambdaErrors', new cloudwatch.MathExpression({
      expression: functions.map((_, i) => `e${i}`).join('+'),
      usingMetrics: Object.fromEntries(functions.map((f, i) => [`e${i}`, f.metricErrors({ period })])),
      period,
    }));
    alarm('PipelineFailures', stateMachine.metricFailed({ period }));

    if (alertEmail)
      new budgets.CfnBudget(this, 'Budget', {
        budget: { budgetType: 'COST', timeUnit: 'MONTHLY', budgetLimit: { amount: 20, unit: 'USD' } },
        notificationsWithSubscribers: [50, 80, 100].map((threshold) => ({
          notification: { notificationType: 'ACTUAL', comparisonOperator: 'GREATER_THAN', threshold },
          subscribers: [{ subscriptionType: 'EMAIL', address: alertEmail }],
        })),
      });
  }
}
