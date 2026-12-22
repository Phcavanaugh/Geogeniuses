/* Runs the computer player off the main thread so the page never freezes. */
importScripts('engine.js', 'ai.js');
onmessage = e => postMessage({ id: e.data.id, move: PowerChessAI.choose(e.data.state, e.data.level, e.data.seen) });
