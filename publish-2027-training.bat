@echo off
REM Publishes the 2027 training content update. Double-click to run.
cd /d "%~dp0"
setlocal

echo.
echo === 1/2  Deploying the backend (Convex) ===
call bunx convex deploy -y || goto :fail

echo.
echo === 2/2  Publishing the website (git push to Vercel) ===
set FILES=convex/learning.ts convex/lib/learningSeed.ts src/lib/motor-physics.ts src/pages/learning-manage.tsx src/pages/lesson-motor-ratio.tsx src/pages/lesson-read-lights.tsx publish-2027-training.bat
git add -- %FILES% || goto :fail
git commit -m "Update training content for 2027 (Systemcore, 18-motor limit, Impact Award refresh, new build and wiring skills)" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -m "Claude-Session: https://claude.ai/code/session_01WEtP5mTBTCS7mKxxBcXjbu" -- %FILES%
git push || goto :fail

echo.
echo ==================================================
echo  Done!  Give Vercel about 2 minutes to rebuild.
echo ==================================================
echo.
pause
exit /b 0

:fail
echo.
echo Something went wrong above. Copy the red text and send it to Claude.
pause
exit /b 1
