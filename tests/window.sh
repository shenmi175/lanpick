#!/bin/bash
set -eu
export GDK_BACKEND=x11
bin/lanpick > /tmp/lanpick-window.log 2>&1 &
pid=$!
echo $pid >/tmp/lanpick-window.pid
/usr/bin/python3 tests/desktop.py $pid > report/desktop.txt || xwininfo -root -tree | grep -Ei "lanpick|轻收|1000x720"
sleep 12
/usr/bin/python3 tests/desktop.py $pid warm > report/warm.txt
wait $pid
