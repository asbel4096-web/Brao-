# How the server gets into Firebase

The server needs an identity to read the database and check sign-ins. No key has to be stored: Vercel gives each deployment a short-lived token, and Google exchanges it for one hour of access as a service account.

## State on 26 December 2026

| Item | Finding |
| --- | --- |
| Project | `bratsho-auto-reply`, number `355340417470` |
| Signed-in account | Listed as **Owner** on the project's IAM page. It is not limited to a developer role. |
| Service account | `firebase-adminsdk-fbsvc@bratsho-auto-reply.iam.gserviceaccount.com`, created by Firebase |
| Vercel token | On for project `bratsho-auto-reply`, team issuer |
| Code | Supports the exchange, Application Default Credentials and a key |
| Trust | Created on 26 December 2026 for the Preview environment only, with the owner's approval. `/api/health` on staging answers 200 without any key. |
| **Remaining** | Production has no access. It needs its own setup when the owner decides to go live. |

## Which identity is used

The first match wins, and a wrong value stops the server instead of falling through to the next one.

1. `GCP_WORKLOAD_IDENTITY_PROVIDER` is set: Vercel's token. For the deployed app.
2. `FIREBASE_USE_ADC=true`: Application Default Credentials. For a server that runs on Google Cloud.
3. `FIREBASE_PRIVATE_KEY`: a service account key. Last choice.

Local work needs none of these. `npm run dev:local` uses the Firebase emulator, with a project ID that cannot reach a real project.

## Permissions

Owner covers all of this. Anyone else needs only these two roles, and only while doing the setup:

| Role | On | For |
| --- | --- | --- |
| Workload Identity Pool Admin, `roles/iam.workloadIdentityPoolAdmin` | The project | Creating the pool and provider |
| Service Account Admin, `roles/iam.serviceAccountAdmin` | That one service account | Letting Vercel act as it |

The deployed app gets one role: Workload Identity User, `roles/iam.workloadIdentityUser`, on that one service account. The service account itself needs nothing new.

## Setup

Already done for Preview, in the Google Cloud console. These commands do the same. Run them in Cloud Shell, with project `bratsho-auto-reply` selected:

```bash
gcloud services enable iamcredentials.googleapis.com --project=bratsho-auto-reply

gcloud iam workload-identity-pools create vercel \
  --project=bratsho-auto-reply --location=global --display-name="Vercel"

gcloud iam workload-identity-pools providers create-oidc vercel \
  --project=bratsho-auto-reply --location=global --workload-identity-pool=vercel \
  --issuer-uri="https://oidc.vercel.com/asbel4096-webs-projects" \
  --allowed-audiences="https://vercel.com/asbel4096-webs-projects" \
  --attribute-mapping="google.subject=assertion.sub" \
  --attribute-condition="assertion.sub == 'owner:asbel4096-webs-projects:project:bratsho-auto-reply:environment:preview'"

gcloud iam service-accounts add-iam-policy-binding \
  firebase-adminsdk-fbsvc@bratsho-auto-reply.iam.gserviceaccount.com \
  --project=bratsho-auto-reply --role=roles/iam.workloadIdentityUser \
  --member="principal://iam.googleapis.com/projects/355340417470/locations/global/workloadIdentityPools/vercel/subject/owner:asbel4096-webs-projects:project:bratsho-auto-reply:environment:preview"
```

Then set this in Vercel for Preview. It is not secret:

```
GCP_WORKLOAD_IDENTITY_PROVIDER=projects/355340417470/locations/global/workloadIdentityPools/vercel/providers/vercel
```

Redeploy. `/api/health` must answer `{"ok":true}`. New permissions can take a few minutes to work.

Only the Preview environment of this one Vercel project is accepted. Production needs its own condition and binding, ending in `environment:production`, when the owner decides to go live. Renaming the Vercel team or project breaks the link until both are updated.

## To undo

Remove the binding, or disable the provider. Access ends within an hour, when the last token expires.

## Keys

A key was created in the Firebase console on 26 December 2026 and has not been entered anywhere. The exchange works, so with the owner's approval delete that key in Google Cloud under Service Accounts > Keys, then delete its downloaded file. Never commit, send or paste a key.
