// Floe 404 page: show the address that wasn't found and start the snow.
import "./notfound.css";
import { initSnow } from "../landing/snow.js";

const path = location.pathname + location.search;
const box = document.querySelector("[data-path]");
if (box && path && path !== "/404" && path !== "/404.html") {
  let shown = path;
  try { shown = decodeURIComponent(path); } catch {}
  box.querySelector("code").textContent = shown.slice(0, 80);
  box.hidden = false;
}
initSnow();
