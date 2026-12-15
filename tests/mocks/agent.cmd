@echo off
rem The stub `agent` of the desktop suite: see agent.ts beside it.
node --no-warnings --experimental-strip-types "%~dp0agent.ts" %*
