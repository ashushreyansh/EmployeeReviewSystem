const express = require("express");
const path = require("path");
require("./config/mongoose");
const Router = require("./routes/router");

const app = express();
const port = process.env.PORT || 3000;

app.set("trust proxy", 1);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));
app.use("/", Router);

app.listen(port, () => {
  console.log(`server running on port: ${port}`);
});