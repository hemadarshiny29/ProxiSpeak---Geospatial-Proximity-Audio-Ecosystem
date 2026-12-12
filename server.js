const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;
const users = {};

app.use(express.static(__dirname));
app.get("/health", (req, res) => res.json({ status: "ProxiSpeak server is running" }));

io.on("connection", socket => {
  const count = Object.keys(users).length;
  users[socket.id] = { id: socket.id, x: 25 + (count % 4) * 15, y: 35 + (count % 3) * 15 };
  console.log("User connected:", socket.id);
  socket.emit("currentUsers", users);
  io.emit("usersUpdate", users);

  socket.on("move", position => {
    if (!users[socket.id]) return;
    const x = Number(position?.x), y = Number(position?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    users[socket.id].x = Math.max(2, Math.min(98, x));
    users[socket.id].y = Math.max(2, Math.min(98, y));
    io.emit("usersUpdate", users);
  });

  for (const eventName of ["webrtc-offer", "webrtc-answer", "webrtc-ice-candidate"]) {
    socket.on(eventName, data => {
      if (!data || typeof data.target !== "string" || !data.target) return;
      io.to(data.target).emit(eventName, { ...data, sender: socket.id });
    });
  }

  socket.on("disconnect", () => {
    delete users[socket.id];
    console.log("User disconnected:", socket.id);
    io.emit("usersUpdate", users);
  });
});
server.listen(PORT, () => console.log(`ProxiSpeak running at http://localhost:${PORT}`));
