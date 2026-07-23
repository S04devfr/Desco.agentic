const { Server } = require("socket.io");
const eventBus = require("../core/eventBus");

let io;

function attachLiveOffice(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  io.on("connection", (socket) => {
    console.log(`[LiveOffice] Yangi brauzer bog'landi: ${socket.id}`);
    
    // Ulanish tasdig'ini yuboramiz
    socket.emit("connected", { status: "ready" });

    socket.on("disconnect", () => {
      console.log(`[LiveOffice] Brauzer uzildi: ${socket.id}`);
    });
  });

  // eventBus'dan keladigan agent faoliyatini ulangan brauzerlarga uzatamiz
  eventBus.on("agent_activity", (data) => {
    console.log("[LiveOffice Server] Emitting agent_activity to client:", data);
    if (io) {
      io.emit("agent_activity", data);
    }
  });

  console.log("[LiveOffice] Socket.IO server faollashtirildi.");
}

module.exports = { attachLiveOffice };
