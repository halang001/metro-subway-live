const API_BASE = "https://swopenAPI.seoul.go.kr/api/subway";
const $ = (selector) => document.querySelector(selector);
const form = $("#search-form");
const stationInput = $("#station-input");
const statusPanel = $("#status");
const arrivalList = $("#arrival-list");
const resultTitle = $("#result-title");
const refreshButton = $("#refresh-button");
const updatedAt = $("#updated-at");
const settingsDialog = $("#settings-dialog");
let currentStation = "";
let refreshTimer = null;

const lineNames = {
  "1001":"1호선","1002":"2호선","1003":"3호선","1004":"4호선",
  "1005":"5호선","1006":"6호선","1007":"7호선","1008":"8호선",
  "1009":"9호선","1063":"경의중앙선","1065":"공항철도","1067":"경춘선",
  "1075":"수인분당선","1077":"신분당선","1092":"우이신설선","1093":"서해선",
  "1094":"신림선"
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
  arrivalList.innerHTML = "";
  if (!items?.length) {
    showStatus("표시할 도착 정보가 없습니다", "운행 정보가 없거나 해당 역의 데이터가 아직 도착하지 않았습니다.", "ⓘ");
    return;
  }
  statusPanel.hidden = true;
  for (const item of items) {
    const line = lineNames[item.subwayId] || item.trainLineNm?.split(" - ")[0] || "수도권 전철";
    const destination = item.trainLineNm || item.arvlMsg3 || "행선지 정보 없음";
    const detail = [item.arvlMsg2, item.btrainSttus, item.recptnDt ? `정보 생성 ${item.recptnDt}` : ""].filter(Boolean).join(" · ");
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
  const key = localStorage.getItem("metroSeoulApiKey") || "sample";
  currentStation = station;
  resultTitle.textContent = `${station}역 도착 정보`;
  refreshButton.disabled = true;
  showStatus("도착 정보를 불러오는 중입니다", "서울시 교통정보 시스템에 연결하고 있습니다.", "⏳");
  try {
    const url = `${API_BASE}/${encodeURIComponent(key)}/json/realtimeStationArrival/0/30/${encodeURIComponent(station)}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`API 요청 오류 (${response.status})`);
    const data = await response.json();
    if (data.errorMessage) {
      const message = data.errorMessage.message || "API 응답 오류";
      if (data.errorMessage.code === "INFO-200" || data.errorMessage.code === "INFO-000") {
        renderArrivals([]);
      } else {
        throw new Error(message);
      }
    } else {
      renderArrivals(data.realtimeArrivalList || []);
    }
    updatedAt.textContent = `마지막 조회: ${new Date().toLocaleTimeString("ko-KR")}`;
    refreshButton.disabled = false;
    clearInterval(refreshTimer);
    refreshTimer = setInterval(() => fetchArrivals(currentStation), 30000);
  } catch (error) {
    arrivalList.innerHTML = "";
    showStatus("실시간 정보를 가져오지 못했습니다", `${error.message}. 인증키 설정과 역 이름을 확인해 주세요.`, "⚠️");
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
