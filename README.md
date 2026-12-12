# ProxiSpeak – Virtual Proximity Workspace

A multi-page virtual office demo with a login/signup screen, overview dashboard, team directory, meeting spaces, activity page, settings, real-time avatar movement and WebRTC proximity voice chat.

## Run locally
1. Install Node.js.
2. Open this folder in VS Code.
3. Run `npm install`.
4. Run `npm start`.
5. Open `http://localhost:3000` in two browser tabs to test multiplayer.

## Demo account note
The login/signup flow is a **front-end demonstration only**. Account details are stored in browser localStorage and are not securely authenticated by a server. Do not use real passwords. A production deployment needs a backend authentication system, password hashing, database storage and HTTPS.

## Voice note
Microphone access is allowed on localhost or HTTPS. Use headphones for two-tab testing. Some networks require a TURN server for reliable WebRTC connectivity; this demo currently uses public STUN servers.
