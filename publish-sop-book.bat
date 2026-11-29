@echo off
REM Publishes the SOP Book (/SOP): suggestions backend to Convex, then the site to Vercel.
REM Safe to run again: it only commits what changed. Double-click it from the DolphinApps folder.
cd /d "%~dp0"
setlocal

echo.
echo  [1/3] Updating the Convex backend (SOP suggestions table)...
call bunx convex deploy -y || goto :fail

set FILES=publish-sop-book.bat .gitignore index.html convex/schema.ts convex/sopSuggestions.ts convex/_generated/api.d.ts src/main.tsx src/components/navigation.tsx src/components/app-launcher.tsx src/pages/home.tsx src/lib/sop-book.ts src/pages/sop-book.tsx src/pages/sop-page.tsx src/pages/sop-suggestions.tsx src/components/sop-book src/sop-content sops

echo.
echo  [2/3] Committing the SOP Book...
git add -- %FILES% || goto :fail
git commit -m "SOP Book: 74 SOPs, adds laser cutter and 19 SOPs covering Spectrum 3847 and Team 581 trainings" -m "New: shop safety, hand tools, assembly standards, swerve service, robot maintenance, prototyping, design process, wiring and network, pneumatics, software workflow, mechanism tuning, autonomous validation, vision setup, onboarding, Slack and youth protection, leadership, goal setting, brand standards, awards. Extended router finishing, scouting data quality and alliance partner checks. Includes the /SOP site and suggest-an-edit if not yet published." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -m "Claude-Session: https://claude.ai/code/session_01WEtP5mbGsvMEPLbiauPbPn" -- %FILES% || goto :fail

echo.
echo  [3/3] Pushing...
git push || goto :fail

echo.
echo  Done!  Give Vercel about 2 minutes to rebuild, then open
echo  https://apps.robotdolphins.org/SOP
echo.
pause
exit /b 0

:fail
echo.
echo  Something went wrong above. Nothing after that step ran.
echo  If it says "nothing to commit", everything is already published.
echo  Otherwise copy the red text and send it to Claude.
pause
exit /b 1
