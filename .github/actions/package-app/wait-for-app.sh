#!/usr/bin/env bash
# Copyright (c) 2023-2025 Datalayer, Inc.
# Distributed under the terms of the Modified BSD License.
#
# Waits for the app's build of this run: returns once the job named
# APP_JOB has uploaded the app-dist artifact (the artifact is listed, or its
# APP_UPLOAD_STEP succeeded),
# fails when that job fails or is cancelled, or after ten minutes.
#
# The platform jobs start with the run, set themselves up while the app is
# built, and wait here: they do not queue behind the build.
#
# Needs GH_TOKEN (actions: read), GITHUB_REPOSITORY, GITHUB_RUN_ID,
# GITHUB_RUN_ATTEMPT.

set -euo pipefail

: "${APP_JOB:?the name of the job that builds the app}"
: "${APP_UPLOAD_STEP:?the name of its upload step}"

jobs="repos/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}/attempts/${GITHUB_RUN_ATTEMPT}/jobs?per_page=100"
artifacts="repos/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}/artifacts?name=app-dist"
deadline=$((SECONDS + 600))

while [ "$SECONDS" -lt "$deadline" ]; do
  # "<job conclusion> <upload step conclusion>", "none" where there is none yet.
  state="$(gh api "$jobs" --jq "
    [.jobs[] | select(.name == \"${APP_JOB}\")][0]
    | if . == null then \"none none\"
      else \"\(.conclusion // \"none\") \(([.steps[]? | select(.name == \"${APP_UPLOAD_STEP}\")][0].conclusion) // \"none\")\"
      end" 2>/dev/null || echo "unread unread")"
  job="${state% *}"
  upload="${state#* }"
  # The artifact is listed the moment it is uploaded, a few seconds before
  # the step is said done. On a re-run the first attempt's artifact is
  # listed too, so only the step counts there.
  if [ "$upload" != "success" ] && [ "${GITHUB_RUN_ATTEMPT}" = "1" ]; then
    listed="$(gh api "$artifacts" --jq '.total_count' 2>/dev/null || echo 0)"
    if [ "$listed" != "0" ]; then
      upload="success"
    fi
  fi
  if [ "$upload" = "success" ]; then
    echo "The app build is uploaded (after ${SECONDS}s)."
    exit 0
  fi
  case "$job" in
    failure | cancelled | skipped | timed_out)
      echo "::error::${APP_JOB} ended ${job}: there is no app build to package."
      exit 1
      ;;
  esac
  sleep 3
done

echo "::error::No app build from ${APP_JOB} in ten minutes."
exit 1
