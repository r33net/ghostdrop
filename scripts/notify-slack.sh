#!/bin/sh
# Posts one line about a repository event to a Slack incoming webhook.
# Called by .github/workflows/notify.yml; all values arrive as environment
# variables. Without SLACK_WEBHOOK_URL (forks, missing secret) it does nothing.
set -eu
[ -n "${SLACK_WEBHOOK_URL:-}" ] || { echo "no webhook configured, skipping"; exit 0; }

# Slack reads &, < and > as markup; titles and commit messages are free text.
esc() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }
first_line() { printf '%s' "$1" | head -n 1; }

case $EVENT in
    push)
        subject=$(esc "$(first_line "$COMMIT_MESSAGE")")
        count=$(printf '%s' "${COMMIT_IDS:-[]}" | jq 'length')
        more=""
        if [ "$count" -gt 1 ]; then more=" (+$((count - 1)) weitere)"; fi
        text=":pencil2: *$REPO* <$COMPARE_URL|Push auf main> von $ACTOR: $subject$more" ;;
    release)
        text=":package: *$REPO* <$RELEASE_URL|Release $(esc "$RELEASE_NAME")> veröffentlicht" ;;
    pull_request)
        text=":inbox_tray: *$REPO* <$PR_URL|Pull Request #$PR_NUMBER> von $PR_AUTHOR: $(esc "$PR_TITLE")" ;;
    workflow_run)
        if [ "$RUN_CONCLUSION" = success ]; then icon=":white_check_mark:"; state="erfolgreich"; else icon=":x:"; state="fehlgeschlagen ($RUN_CONCLUSION)"; fi
        # A pull request from a fork can come from a branch called main as well.
        where="$(esc "$RUN_BRANCH")"
        [ "${RUN_EVENT:-}" != pull_request ] || where="Pull Request ($(esc "${RUN_HEAD_REPO:-}"):$where)"
        text="$icon *$REPO* <$RUN_URL|$RUN_NAME> auf $where $state" ;;
    *)
        echo "unknown event $EVENT" >&2; exit 1 ;;
esac

jq -n --arg text "$text" '{text: $text}' \
    | curl -sS --fail --max-time 20 -X POST -H 'Content-Type: application/json' --data @- "$SLACK_WEBHOOK_URL" >/dev/null
echo "sent: $text"
