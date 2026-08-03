# Release setup

One-time setup, performed by the repository owner.

## Android signing key

Android refuses to install an update signed with a different key than the
installed version. This keystore is therefore permanent: losing it means every
existing install must be uninstalled before it can be updated, taking its saved
battles with it. Back it up somewhere durable and outside this repository.

It already exists at `~/keys/relicfighter-release.keystore`, generated with:

    keytool -genkeypair -v \
      -keystore ~/keys/relicfighter-release.keystore \
      -alias relicfighter \
      -keyalg RSA -keysize 4096 -validity 10000

Encode it for GitHub:

    base64 -i ~/keys/relicfighter-release.keystore | pbcopy

## Repository secrets

Settings → Secrets and variables → Actions → New repository secret:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | the base64 blob copied above |
| `ANDROID_KEYSTORE_PASSWORD` | the store password |
| `ANDROID_KEY_ALIAS` | `relicfighter` |
| `ANDROID_KEY_PASSWORD` | the key password |

Do not commit the keystore, the base64 blob, or any of these passwords.

## Cutting a release

    npm version patch
    git push --follow-tags

This builds both platforms and publishes a Release named after the new tag.

To exercise the pipeline without publishing anything, run the Release workflow
manually from the Actions tab. Both platforms build and the artifacts are
downloadable from the run summary, but no Release is created.
