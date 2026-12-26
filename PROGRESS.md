# Progress

## Evidence of Amplify skill use

- 2026-12-24: Agent Toolkit for AWS installed (26 skills, including `aws-amplify`).
- 2026-12-24: `aws-amplify` skill loaded during planning. Keep a screenshot of this session as proof.

## Milestones

- [x] Plan approved
- [x] Scaffold (backend and frontend)
- [x] Shared logic and unit tests
- [x] Lambdas tested with sample events
- [x] State machine and CDK synth
- [x] React UI and component tests
- [x] Playwright end-to-end test
- [x] Evaluation with mocks
- [x] Secret scan of publishable files (repeat before the first push; no commits yet)
- [x] Deployment (approval per step)
- [x] Live test of one sample notice
- [x] Evaluation on AWS (24 notices, text input)
- [x] DEMO_SCRIPT.md
- [x] ARTICLE_DRAFT.md
- [x] README and LICENSE

## Notes

- 2026-12-24: Chosen: Paid plan upgrade with Textract, Guardrails for masking, Claude Haiku 5.5.
- Upgrade to the Paid plan: owner declined on 2026-12-24.
- 2026-12-24: Textract and Comprehend are denied on the Free plan. See PLAN.md section 1.
- 2026-12-24: Region is us-east-2.
- Deadline: January 15, 2027, 11:59 PM PST.
- 2026-12-24: Local build done. 50 tests and 2 end-to-end tests pass. CDK synth passes. Nothing created in AWS.
- 2026-12-24: gitleaks on publishable files: no leaks. Its 29 findings in cdk.out (ignored by git) were in generated templates.
- Not yet verified against real AWS: Textract, both guardrails, the Claude call, IAM permissions.
- Not yet done: screen reader and contrast audit of the UI.
- 2026-12-24: Test call to Claude Haiku 5.5 failed with AccessDeniedException ("not available for this account"). All Claude models checked show no agreement, and the Anthropic use case form is not filled out in us-east-2. User to submit the form, then retest. Amazon Nova Lite shows as available.
- 2026-12-24: Switched to Nova 2 Lite and free OCR. The packaged OCR Lambda ran locally on a sample PDF and photo. Claude remains blocked.
- Owner to confirm the hackathon rules allow a non-Claude model and no Textract.
- 2026-12-24: Region bootstrapped and sandbox deployed to us-east-2. Two samples ran end to end (12.9 s photo, 5.0 s PDF). Summary grades 2.2 and 6.1. Both left dates out after the retry: the issue date in both, and the May 1, 2027 termination date in the benefits notice. The check flagged them. Prompt fix pending.
- 2026-12-24: Prompt fix and retry-with-sentence fix made and deployed. Water bill now complete; Nova still omits May 1, 2027 in the benefits notice. The warning now quotes the missed sentence from the letter.
- 2026-12-24: Real evaluation: 24 of 24 complete, grade 9.0 to 4.1, Bedrock cost $0.00068 per notice. See eval/results.md.
- 2026-12-24: Code published to a public GitHub repository.
- 2026-12-24: GitHub-connected Amplify builds failed ("Unable to assume specified IAM Role"); cause not found. Owner chose to deploy from the local machine.
- 2026-12-24: Live at https://main.d28dvy04oyahy8.amplifyapp.com. Water bill sample passed in a real browser with no console errors. Both samples ran on the production backend (12.9 s photo, 5.1 s PDF); the benefits notice still omits May 1, 2027 and the check flags it.
- 2026-12-24: Sandbox backend deleted to save credits. Only the production backend remains.
- 2026-12-25: Added the agency-notice check and progress steps; deployed. Live test: water bill sample summarized (10.8 s), a fictional recipe rejected (5.4 s). Evaluation: 24 of 24 notices complete, 8 of 8 non-notices rejected.
- 2026-12-25: Website moved to Amplify Gen 3 (hackathon page asks for the new AWS Amplify): https://notice-translator.amplify.app. Backend unchanged apart from the allowed address. Live test: sample summarized (12.1 s), recipe rejected (5.7 s). Lock file repaired.
- 2026-12-25: Added proof highlighting, a check for facts not in the letter, and a calendar reminder. Published and tested live with the benefit letter; the model kept May 1, 2027 in both runs.
- 2026-12-25: 12 simulated photos showed misread and lost figures, sideways failures and a false 'not English'. Fixed (adaptive reading, rotation, two-reading comparison, deadline line breaks, English fallback): 48/48 figures locally; five photos checked live. Real phone photos not yet tested.

## 2026-12-25: checks for meaning and mix-ups

- Added contact checks, code mix-up checks (deadline, "by"/"after", fee) and a second model reading of the finished summary.
- Changed the screen wording so the ticks do not suggest the whole summary is verified; corrected the demo script claim.
- Planted-mistake test on real summaries (eval/checks.md): 73/167 before, 167/167 after; warnings on unchanged summaries 2/30 before, 9/30 after.
- Deployed backend and site; live benefit sample and 5 simulated photos tested.

## 2026-12-25: source sentences, "try to fool the checks", AWS comparison

- The model names the letter sentences for each summary line; code checks them. First version failed (half the sources, 7 of 30 letters unfinished); fixed with a worked example and a tolerant reader.
- New endpoint POST /jobs/{id}/try plants one of nine fixed mistakes; 12 tries per notice.
- eval/checks.md: 172/173 caught, 9/30 clean summaries warned; AWS contextual grounding at 0.7: 136/173, 2/30.
- eval/results.md rerun: 24/24, grade 9.0 to 4.5, $0.00088 per document before the second reading.
- A test-only guardrail "notice-eval-grounding" (id y4m3yr6e59rv) was created for the comparison. It costs nothing while idle.

## 2026-12-26: date math and false alarm fixes

- shared/dates.ts counts "within N days/weeks/months" dates; shown with working and a calendar button. Not for business days or receipt.
- False alarms fixed: amounts in words, "that date" sources, start date read as deadline, second-reading claim wording. The model is told not to calculate dates.
- eval/checks.md: 171/172 caught, 1/30 clean summaries warned (was 9/30; measured on the letters used to fix them).
- Deployed backend and site; tax and parking samples checked live; accessibility scan clean.
