# The AI dropped the date my benefits would end. So I stopped trusting it.

**Demo video:** https://youtu.be/iGiWfZEJcEQ

**Live app:** https://notice-translator.amplify.app

**Code:** https://github.com/Sathishkumar1805/notice-translator

## The problem

One of my test letters is a made-up benefit renewal notice. It asks for proof of income and address by April 2, 2027, then says benefits will end on May 1, 2027 if the reader does not comply.

I asked an AI model to put it in plain English. The summary was clear and friendly, and it left out May 1. Nothing looked wrong, so a reader would never go back to check.

## What I built

Notice Translator turns an official letter, uploaded as a PDF or a photo, into plain English. It shows what the letter says, what to do, the deadline, the amounts and how to reach the agency.

It is for anyone facing a confusing letter, such as someone helping a parent renew benefits. They need to know what to send, by when, and what happens if it is late. It is a demo: English only, and not legal or benefits advice.

## The "aha" moment

My first idea was to fix the model with a better prompt. It still dropped the date. So I stopped asking the model to promise, and let code do the part that has to be right.

Code finds every date and dollar amount in the original and looks for each one in the summary. If one is missing, the app says so and quotes the sentence straight from the letter. The lesson: when a fact must reach the user, deliver it with code and let the model do the rewriting.

## Show, don't ask for trust

- **Show in letter** highlights the sentence behind a summary line, on your own photo if you uploaded one.
- A second AI reading checks whether the letter supports what the summary says.
- Deadlines like "within 30 days" are counted out where the letter allows it, and can be added to a calendar.
- **Try to fool the checks** plants a mistake in a copy of your summary and shows whether it gets caught.

## How it works

The website runs on AWS Amplify. Behind it, AWS Lambda and Step Functions read the file, hide personal details with Amazon Bedrock Guardrails, summarize with Amazon Nova 2 Lite and run the checks. Uploads are deleted after a day and results expire after 24 hours.

## Does it work?

I planted 172 deliberate mistakes in summaries of 30 fictional notices. Code alone caught 109. The second AI reading alone caught 151. Together they caught 171, so each covers what the other misses.

Treat that with care. The mistakes were blunt, I knew what kinds I would plant, and real mistakes can be subtler. The checks can also raise false alarms.

## A tip that helped

Check what your account can use before you design around it. My AWS project on the Free plan refused some services I had planned on, including Amazon Textract. A few small test requests showed this early. The Amplify skill from the Agent Toolkit for AWS also helped me deploy the website.

## What I learned and would do differently

I would test model access and do a first deployment on day one. My Git-connected builds failed with a role error I never solved, so I deployed from my laptop.

I would also start with real phone photos. On computer-generated ones, dim light turned $316.00 into $31.00 with no warning. The app now reads each photo two ways and flags figures that disagree. A figure misread the same way twice would still slip through, so keep the original letter in view.

## What it costs to run

Amazon Bedrock costs about **$0.0014 per document**, calculated from token use at list prices, not from a bill. Lambda and other services are not included. The website is on Amplify's free plan. The one fixed cost is AWS WAF, which protects the backend, at about $6 a month.
