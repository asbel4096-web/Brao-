# Data processing

A draft for the owner and a lawyer. It describes what the software does and claims no certification or legal compliance.

| Data | Purpose | Where | Kept |
| --- | --- | --- | --- |
| Members' email and role | Access | Firebase | Until removed |
| Page or account name and ID | Identify the account | Firestore | Until the data is deleted |
| Meta access token | Read comments and publish replies | Firestore, encrypted | Until disconnection |
| Comment text, time, ID | Answer it | Firestore | 7 to 365 days, 90 by default |
| Commenter's ID | Avoid repeated replies | Keyed hash only | With the comment |
| Commenter's name | Only when a template uses `{customer_name}`: read from Meta while sending and put in that reply | Not stored | |
| Post text and link | Understand the question | Firestore | Same period |
| Business facts and rules | Write replies | Firestore | Until deleted |
| Usage counts and cost | Limits and billing | Firestore | After deletion too; no text |
| Action log | Security | Firestore | Until it expires |

## Companies that process data

Meta (source and destination), Google Firebase (sign-in, storage, scheduled job), Vercel (hosting), and the AI provider when AI is on. The AI provider receives the comment's text, the post's text and the business facts, never the commenter's name or ID. A commenter can still write personal details inside a comment.

## Requests from people

| Request | How |
| --- | --- |
| A business deletes everything | Security page, by the owner |
| A business removes the app at Meta | Meta calls the app: access ends. A deletion request also removes the data and returns a code. |
| Someone deletes their comment | Meta reports it and the text is erased |

## The owner must decide

[Legal name and address] [Privacy contact] [Legal basis and applicable law] [Hosting regions] [Agreements with each processor] [Whether customers need a signed processing agreement]
