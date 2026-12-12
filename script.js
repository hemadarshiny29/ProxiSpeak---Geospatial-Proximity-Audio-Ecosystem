// ProxiSpeak - multiplayer virtual office with proximity-based WebRTC audio
"use strict";

const myAvatar = document.getElementById("myAvatar");
const friendAvatar = document.getElementById("friendAvatar");
const peopleList = document.getElementById("peopleList");
const distanceValue = document.getElementById("distanceValue");
const audioStatus = document.getElementById("audioStatus");
const volumeBar = document.getElementById("volumeBar");
const startAudioButton = document.getElementById("startAudio");
const startVoiceChatButton = document.getElementById("startVoiceChat");
const voiceStatus = document.getElementById("voiceStatus");
const officeMap = document.getElementById("officeMap");

const socket = io();
let mySocketId = null;
let connectedUsers = {};
let myX = 30, myY = 48;
const step = 3;

let demoAudioContext = null;
let demoOscillator = null;
let demoGainNode = null;
let localStream = null;
const peerConnections = new Map();
const remoteAudioElements = new Map();
const pendingCandidates = new Map();
const creatingOffers = new Set();

const rtcConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" }
  ]
};

socket.on("connect", () => {
  mySocketId = socket.id;
  console.log("Connected to ProxiSpeak:", mySocketId);
});
socket.on("disconnect", () => {
  peopleList.textContent = "Reconnecting...";
  voiceStatus.textContent = "Server disconnected. Reconnecting...";
});
socket.on("currentUsers", users => updateUsers(users));
socket.on("usersUpdate", users => updateUsers(users));

function updateUsers(users) {
  connectedUsers = users || {};
  window.proxiConnectedUsers = connectedUsers;
  window.proxiSocketId = mySocketId;
  updateMyPosition();
  renderPeople();
  updateRemoteAvatars();
  updateProximity();
  handleConnectedUsers();
}
function updateMyPosition() {
  if (!mySocketId || !connectedUsers[mySocketId]) return;
  myX = Number(connectedUsers[mySocketId].x);
  myY = Number(connectedUsers[mySocketId].y);
  myAvatar.style.left = myX + "%";
  myAvatar.style.top = myY + "%";
}
function renderPeople() {
  peopleList.innerHTML = "";
  const ids = Object.keys(connectedUsers);
  if (!ids.length) {
    peopleList.textContent = "No users online";
    return;
  }
  ids.forEach((id, index) => {
    const person = document.createElement("div");
    person.className = "person";
    const avatar = document.createElement("div");
    avatar.className = "person-avatar";
    avatar.textContent = id === mySocketId ? "👩🏻‍💻" : "👨🏻‍💻";
    const details = document.createElement("div");
    details.className = "person-details";
    const name = document.createElement("strong");
    name.textContent = id === mySocketId ? "You" : "Teammate " + index;
    const status = document.createElement("span");
    status.textContent = id === mySocketId ? "You are here" : "Connected teammate";
    const dot = document.createElement("span");
    dot.className = "online-dot";
    details.append(name, status);
    person.append(avatar, details, dot);
    peopleList.appendChild(person);
  });
}
function updateRemoteAvatars() {
  friendAvatar.style.display = "none";
  const others = Object.keys(connectedUsers).filter(id => id !== mySocketId);
  document.querySelectorAll(".dynamic-avatar").forEach(el => {
    if (!others.includes(el.dataset.userId)) el.remove();
  });
  others.forEach((id, index) => {
    const user = connectedUsers[id];
    let avatar = document.querySelector(`.dynamic-avatar[data-user-id="${id}"]`);
    if (!avatar) {
      avatar = document.createElement("div");
      avatar.className = "avatar dynamic-avatar";
      avatar.dataset.userId = id;
      const circle = document.createElement("div");
      circle.className = "avatar-circle";
      circle.textContent = "👨🏻‍💻";
      const name = document.createElement("span");
      name.className = "avatar-name";
      name.textContent = "Teammate " + (index + 1);
      avatar.append(circle, name);
      officeMap.appendChild(avatar);
    }
    avatar.style.left = Number(user.x) + "%";
    avatar.style.top = Number(user.y) + "%";
  });
}
function nearestDistance() {
  let nearest = Infinity;
  Object.keys(connectedUsers).forEach(id => {
    if (id === mySocketId) return;
    const user = connectedUsers[id];
    const dx = myX - Number(user.x), dy = myY - Number(user.y);
    nearest = Math.min(nearest, Math.hypot(dx, dy));
  });
  return nearest;
}
function updateProximity() {
  const distance = nearestDistance();
  if (!Number.isFinite(distance)) {
    distanceValue.textContent = "No users nearby";
    audioStatus.textContent = "Waiting for teammates...";
    volumeBar.style.width = "0%";
    if (demoGainNode && demoAudioContext) demoGainNode.gain.setTargetAtTime(0, demoAudioContext.currentTime, .1);
  } else {
    distanceValue.textContent = distance.toFixed(1) + " units";
    const level = Math.max(0, Math.min(100, 100 - distance * 2));
    volumeBar.style.width = level + "%";
    audioStatus.textContent = distance < 15 ? "A teammate is very close!" :
      distance < 30 ? "A teammate is nearby." : "All teammates are far away.";
    if (demoGainNode && demoAudioContext) demoGainNode.gain.setTargetAtTime(level / 100, demoAudioContext.currentTime, .1);
  }
  updateRemoteAudioVolumes();
}
async function startAudioDemo() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!demoAudioContext) {
      demoAudioContext = new Ctx();
      demoOscillator = demoAudioContext.createOscillator();
      demoGainNode = demoAudioContext.createGain();
      demoOscillator.frequency.value = 440;
      demoGainNode.gain.value = 0;
      demoOscillator.connect(demoGainNode).connect(demoAudioContext.destination);
      demoOscillator.start();
    }
    if (demoAudioContext.state !== "running") await demoAudioContext.resume();
    audioStatus.textContent = "Audio demo is running!";
    updateProximity();
  } catch (err) {
    console.error(err);
    audioStatus.textContent = "Audio demo could not start.";
  }
}
startAudioButton.addEventListener("click", startAudioDemo);

function moveAvatar(direction) {
  if (direction === "up") myY -= step;
  if (direction === "down") myY += step;
  if (direction === "left") myX -= step;
  if (direction === "right") myX += step;
  myX = Math.max(2, Math.min(88, myX));
  myY = Math.max(2, Math.min(82, myY));
  myAvatar.style.left = myX + "%";
  myAvatar.style.top = myY + "%";
  updateProximity();
  if (socket.connected) socket.emit("move", { x: myX, y: myY });
}
document.querySelectorAll(".move-btn[data-direction]").forEach(button =>
  button.addEventListener("click", () => moveAvatar(button.dataset.direction))
);
document.addEventListener("keydown", event => {
  const keys = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
  if (keys[event.key] && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    moveAvatar(keys[event.key]);
  }
});

async function getMicrophone() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Microphone requires localhost or HTTPS and a supported browser.");
  }
  if (!localStream) {
    localStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false
    });
  }
  return localStream;
}
async function createPeerConnection(peerId) {
  if (peerConnections.has(peerId)) return peerConnections.get(peerId);
  const pc = new RTCPeerConnection(rtcConfiguration);
  peerConnections.set(peerId, pc);
  pendingCandidates.set(peerId, []);
  if (localStream) localStream.getTracks().forEach(track => pc.addTrack(track, localStream));

  pc.onicecandidate = event => {
    if (event.candidate && socket.connected) {
      socket.emit("webrtc-ice-candidate", { target: peerId, candidate: event.candidate });
    }
  };
  pc.ontrack = event => {
    let audio = remoteAudioElements.get(peerId);
    if (!audio) {
      audio = document.createElement("audio");
      audio.autoplay = true;
      audio.playsInline = true;
      audio.setAttribute("playsinline", "");
      audio.style.display = "none";
      document.body.appendChild(audio);
      remoteAudioElements.set(peerId, audio);
    }
    const stream = event.streams && event.streams[0];
    if (stream) audio.srcObject = stream;
    audio.play().then(() => {
      voiceStatus.textContent = "Voice connected. Speak with your teammate!";
    }).catch(error => {
      console.warn("Audio playback blocked:", error);
      voiceStatus.textContent = "Voice connected. Click the page once to enable sound.";
    });
    updateRemoteAudioVolumes();
    console.log("Remote audio track received:", peerId);
  };
  pc.onconnectionstatechange = () => {
    console.log("Voice connection", peerId, pc.connectionState);
    if (pc.connectionState === "failed") {
      voiceStatus.textContent = "Voice connection failed. Try again or check network.";
    } else if (pc.connectionState === "connected") {
      voiceStatus.textContent = "Voice connected. Speak with your teammate!";
    }
  };
  pc.oniceconnectionstatechange = () => console.log("ICE:", peerId, pc.iceConnectionState);
  return pc;
}
async function flushCandidates(peerId, pc) {
  const queued = pendingCandidates.get(peerId) || [];
  for (const candidate of queued) {
    try { await pc.addIceCandidate(candidate); }
    catch (err) { console.warn("ICE candidate could not be added:", err); }
  }
  pendingCandidates.set(peerId, []);
}
async function makeVoiceOffer(peerId) {
  if (creatingOffers.has(peerId) || peerConnections.has(peerId)) return;
  creatingOffers.add(peerId);
  try {
    const pc = await createPeerConnection(peerId);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit("webrtc-offer", { target: peerId, offer: pc.localDescription });
    voiceStatus.textContent = "Calling teammate...";
    console.log("Voice offer sent:", peerId);
  } catch (err) {
    console.error("Could not create voice offer:", err);
    voiceStatus.textContent = "Could not start voice chat. Check microphone permission.";
  } finally {
    creatingOffers.delete(peerId);
  }
}
socket.on("webrtc-offer", async data => {
  try {
    await getMicrophone();
    const pc = await createPeerConnection(data.sender);
    if (pc.signalingState !== "stable") {
      await pc.setRemoteDescription(data.offer);
    } else {
      await pc.setRemoteDescription(data.offer);
    }
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    socket.emit("webrtc-answer", { target: data.sender, answer: pc.localDescription });
    await flushCandidates(data.sender, pc);
    console.log("Voice answer sent:", data.sender);
  } catch (err) {
    console.error("Offer handling failed:", err);
    voiceStatus.textContent = "Could not answer voice call. Allow microphone access.";
  }
});
socket.on("webrtc-answer", async data => {
  try {
    const pc = peerConnections.get(data.sender);
    if (!pc) return;
    await pc.setRemoteDescription(data.answer);
    await flushCandidates(data.sender, pc);
    console.log("Voice answer received:", data.sender);
  } catch (err) { console.error("Answer handling failed:", err); }
});
socket.on("webrtc-ice-candidate", async data => {
  try {
    const pc = peerConnections.get(data.sender);
    if (pc && pc.remoteDescription) await pc.addIceCandidate(data.candidate);
    else {
      if (!pendingCandidates.has(data.sender)) pendingCandidates.set(data.sender, []);
      pendingCandidates.get(data.sender).push(data.candidate);
    }
  } catch (err) { console.warn("ICE candidate error:", err); }
});

startVoiceChatButton.addEventListener("click", async () => {
  try {
    startVoiceChatButton.disabled = true;
    voiceStatus.textContent = "Requesting microphone...";
    await getMicrophone();
    voiceStatus.textContent = "Microphone ready. Connecting to teammates...";
    handleConnectedUsers();
    const peers = Object.keys(connectedUsers).filter(id => id !== mySocketId);
    const initiatorPeers = peers.filter(id => mySocketId < id);
    for (const id of initiatorPeers) await makeVoiceOffer(id);
    if (!peers.length) voiceStatus.textContent = "Microphone ready. Waiting for teammates...";
    else if (!initiatorPeers.length) voiceStatus.textContent = "Microphone ready. Waiting for teammate's call...";
  } catch (err) {
    console.error("Microphone error:", err);
    voiceStatus.textContent = err.name === "NotAllowedError"
      ? "Microphone blocked. Allow microphone permission in browser settings."
      : "Microphone unavailable. Use Chrome/Edge on http://localhost:3000.";
    startVoiceChatButton.disabled = false;
  }
});
function handleConnectedUsers() {
  if (!localStream || !mySocketId) return;
  Object.keys(connectedUsers).forEach(peerId => {
    // One side creates the offer, preventing simultaneous-offer collisions.
    if (peerId !== mySocketId && mySocketId < peerId && !peerConnections.has(peerId)) {
      makeVoiceOffer(peerId);
    }
  });
  for (const [peerId, pc] of peerConnections.entries()) {
    if (!connectedUsers[peerId]) {
      pc.close();
      peerConnections.delete(peerId);
      pendingCandidates.delete(peerId);
      const audio = remoteAudioElements.get(peerId);
      if (audio) { audio.pause(); audio.srcObject = null; audio.remove(); }
      remoteAudioElements.delete(peerId);
    }
  }
}
function updateRemoteAudioVolumes() {
  for (const [peerId, audio] of remoteAudioElements.entries()) {
    const user = connectedUsers[peerId];
    if (!user) { audio.volume = 0; continue; }
    const dx = Number(user.x) - myX;
    const dy = Number(user.y) - myY;
    const distance = Math.hypot(dx, dy);
    // Never fully mute at a distance; retain a small audible level.
    audio.volume = Math.max(0.08, Math.min(1, 1 - distance / 100));
  }
}
window.addEventListener("beforeunload", () => {
  if (localStream) localStream.getTracks().forEach(track => track.stop());
  peerConnections.forEach(pc => pc.close());
});

updateProximity();
