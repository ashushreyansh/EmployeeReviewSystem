const dns = require("node:dns");
const mongoose = require("mongoose");

// Windows setups refuse the DNS lookup that mongodb+srv needs
if (process.platform === "win32") {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
}

const uri = process.env.MONGODB_URI;

if (!uri) {
  throw new Error("MONGODB_URI is not set.");
}

mongoose.connection.once("open", () => {
  console.log("Connected to MongoDB");
});

mongoose.connection.on("error", (err) => {
  console.error("MongoDB connection error:", err.message);
});

mongoose.connect(uri).catch((err) => {
  console.error("MongoDB connection failed:", err.message);
  process.exit(1);
});

module.exports = mongoose;