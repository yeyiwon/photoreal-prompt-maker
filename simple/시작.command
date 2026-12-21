#!/bin/zsh -il
cd "${0:a:h}/.." && PORT=4174 node server.js --easy
