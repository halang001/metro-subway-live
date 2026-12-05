const API_BASE = "https://swopenAPI.seoul.go.kr/api/subway";
const $ = (selector) => document.querySelector(selector);
const form = $("#search-form");
const stationInput = $("#station-input");
const lineFilter = $("#line-filter");
const statusPanel = $("#status");
const arrivalList = $("#arrival-list");
const resultTitle = $("#result-title");
const refreshButton = $("#refresh-button");
const updatedAt = $("#updated-at");
const settingsDialog = $("#settings-dialog");
let currentStation = "";
let refreshTimer = null;
let requestSequence = 0;

const lineNames = {
  "1001":"1호선","1002":"2호선","1003":"3호선","1004":"4호선",
  "1005":"5호선","1006":"6호선","1007":"7호선","1008":"8호선",
  "1009":"9호선","1061":"중앙선","1063":"경의중앙선","1065":"공항철도",
  "1067":"경춘선","1075":"수인분당선","1077":"신분당선","1081":"경강선",
  "1032":"GTX-A","1092":"우이신설선","1093":"서해선","1094":"신림선"
};

function showStatus(title, message, icon = "🚇") {
  statusPanel.hidden = false;
  statusPanel.innerHTML = `<div class="empty-icon">${icon}</div><strong>${title}</strong><p>${message}</p>`;
}
function safeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function arrivalLabel(item) {
  const seconds = Number(item.barvlDt);
  if (Number.isFinite(seconds) && seconds >= 0) {
    if (seconds < 60) return "곧 도착";
    return `${Math.floor(seconds / 60)}분 ${seconds % 60}초 후`;
  }
  return item.arvlMsg2 || "도착 정보 확인";
}
function renderArrivals(items) {
  const selectedLine = lineFilter.value;
  const visibleItems = selectedLine === "all"
    ? items
    : items.filter((item) => String(item.subwayId) === selectedLine);

  arrivalList.innerHTML = "";
  if (!visibleItems?.length) {
    const selectedName = selectedLine === "all" ? "" : ` 선택한 ${lineNames[selectedLine] || "노선"}의`;
    showStatus("표시할 도착 정보가 없습니다", `${selectedName} 도착정보가 없거나, 해당 역 구간이 서울시 실시간 API 제공 범위 밖일 수 있습니다.`, "ⓘ");
    return;
  }
  statusPanel.hidden = true;
  for (const item of visibleItems) {
    const line = lineNames[item.subwayId] || item.trainLineNm?.split(" - ")[0] || "수도권 전철";
    const destination = item.trainLineNm || item.bstatnNm || item.arvlMsg3 || "행선지 정보 없음";
    const direction = item.updnLine === "0" ? "상행·내선" : item.updnLine === "1" ? "하행·외선" : "";
    const detail = [direction, item.arvlMsg2, item.btrainSttus, item.recptnDt ? `정보 생성 ${item.recptnDt}` : ""].filter(Boolean).join(" · ");
    const card = document.createElement("article");
    card.className = "arrival-card";
    card.innerHTML = `
      <div><span class="line-tag">${safeText(line)}</span></div>
      <div class="arrival-main"><strong>${safeText(destination)}</strong><span>${safeText(detail || "실시간 운행 정보")}</span></div>
      <div class="arrival-time"><b>${safeText(arrivalLabel(item))}</b><span>${safeText(item.arvlMsg3 || "도착 예정")}</span></div>`;
    arrivalList.appendChild(card);
  }
}
async function fetchArrivals(station) {
  const key = localStorage.getItem("metroSeoulApiKey") || "";
  const sequence = ++requestSequence;
  currentStation = station;
  resultTitle.textContent = `${station}역 도착 정보`;
  refreshButton.disabled = true;
  clearInterval(refreshTimer);
  arrivalList.innerHTML = "";

  if (!key) {
    showStatus("실시간 API 인증키를 등록해 주세요", "우측 상단 ⚙ 설정에서 서울 열린데이터광장 인증키를 입력하면 실제 도착 정보를 조회할 수 있습니다.", "🔑");
    refreshButton.disabled = false;
    settingsDialog.showModal();
    return;
  }

  showStatus("도착 정보를 불러오는 중입니다", "서울시 교통정보 시스템에 연결하고 있습니다.", "⏳");
  try {
    const url = `${API_BASE}/${encodeURIComponent(key)}/json/realtimeStationArrival/1/100/${encodeURIComponent(station)}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`API 요청 오류 (${response.status})`);
    const data = await response.json();
    if (sequence !== requestSequence) return;

    const result = data.RESULT || data.result || data.errorMessage;
    const resultCode = result?.CODE || result?.code;
    const resultMessage = result?.MESSAGE || result?.message;
    if (resultCode && resultCode !== "INFO-000") {
      if (resultCode === "INFO-200") renderArrivals([]);
      else if (resultCode === "INFO-100") throw new Error("인증키가 유효하지 않습니다. 설정에서 키를 확인해 주세요.");
      else throw new Error(resultMessage || `API 오류 (${resultCode})`);
    } else {
      renderArrivals(data.realtimeArrivalList || []);
    }

    updatedAt.textContent = `마지막 조회: ${new Date().toLocaleTimeString("ko-KR")}`;
    refreshButton.disabled = false;
    refreshTimer = setInterval(() => {
      if (currentStation) fetchArrivals(currentStation);
    }, 30000);
  } catch (error) {
    if (sequence !== requestSequence) return;
    arrivalList.innerHTML = "";
    showStatus("실시간 정보를 가져오지 못했습니다", `${error.message}. 잠시 후 다시 시도하거나 인증키 설정을 확인해 주세요.`, "⚠️");
    refreshButton.disabled = false;
  }
}
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const station = stationInput.value.trim().replace(/역$/, "");
  if (!station) {
    stationInput.focus();
    return;
  }
  fetchArrivals(station);
});
document.querySelectorAll("[data-station]").forEach((button) => {
  button.addEventListener("click", () => {
    stationInput.value = button.dataset.station;
    fetchArrivals(button.dataset.station);
  });
});
lineFilter.addEventListener("change", () => {
  if (currentStation) fetchArrivals(currentStation);
});
refreshButton.addEventListener("click", () => currentStation && fetchArrivals(currentStation));
$("#settings-open").addEventListener("click", () => {
  $("#api-key").value = localStorage.getItem("metroSeoulApiKey") || "";
  settingsDialog.showModal();
});
$("#save-key").addEventListener("click", () => {
  const key = $("#api-key").value.trim();
  if (key) localStorage.setItem("metroSeoulApiKey", key);
  else localStorage.removeItem("metroSeoulApiKey");
  settingsDialog.close();
  if (currentStation) fetchArrivals(currentStation);
});
$("#clear-key").addEventListener("click", () => {
  localStorage.removeItem("metroSeoulApiKey");
  $("#api-key").value = "";
});
