// How far behind you a speed trail starts, in metres. From your own eyes a wide trail drawn from where you
// stand wraps round the camera, so those start further back; seen from outside (your ghost, someone
// else's, the hover previews) every trail starts at the runner.
const YOU_LAG = { 'x-dragon': 2.5 };   // the Ink Dragon's body is 1.6 m across at its head

/** id: the trail's item id; key: whose it is ('you' or 'ghost') */
export function trailLag(id, key) { return key === 'you' ? YOU_LAG[id] || 0 : 0; }
