@echo off
REM Publishes three basics lessons. Double-click to run.
cd /d "%~dp0"
setlocal

echo.
echo === 1/2  Deploying the backend (Convex) ===
call bunx convex deploy -y || goto :fail

echo.
echo === 2/2  Publishing the website (git push to Vercel) ===
set FILES=convex/lib/learningSeed.ts src/main.tsx src/components/learning/lesson-bits.tsx src/pages/lesson-fasteners.tsx src/pages/lesson-power-path.tsx src/pages/lesson-shop-safety.tsx publish-basics-lessons.bat
git add -- %FILES% || goto :fail
git commit -m "Add basics lessons: Nuts, bolts and retention; From battery to motor; Shop safety walk" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -m "Claude-Session: https://claude.ai/code/session_01WEtP5mTBTCS7mKxxBcXjbu" -- %FILES%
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
