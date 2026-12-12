import {
  PROVIDERS,
  normalizeArrival
} from "./provider-registry.js";

const SEOUL_PROVIDER = PROVIDERS.seoulOpenData;

const API_BASE = "https://swopenAPI.seoul.go.kr/api/subway";
const API_KEY_STORAGE = "metroSeoulApiKey";

const AIRPORT_API_BASE =
  "https://apis.data.go.kr/B551177/AirportRailroadOperationInfo/getAirportRailroad";
const AIRPORT_API_KEY_STORAGE = "metroAirportRailroadApiKey";

const REFRESH_INTERVAL = 60_000;
const AIRPORT_REFRESH_INTERVAL = 180_000;
const PAGE_SIZE = 1000;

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
const apiKeyInput = $("#api-key");
const airportApiKeyInput = $("#airport-api-key");
const apiTestResult = $("#api-test-result");
const apiTestButton = $("#test-api");

let currentStation = "";
let refreshTimer = null;
let requestSequence = 0;
let cachedArrivals = [];

const lineNames = {
  "1001": "1호선",
  "1002": "2호선",
  "1003": "3호선",
  "1004": "4호선",
  "1005": "5호선",
  "1006": "6호선",
  "1007": "7호선",
  "1008": "8호선",
  "1009": "9호선",
  "1061": "중앙선",
  "1063": "경의중앙선",
  "1065": "공항철도",
  "1067": "경춘선",
  "1075": "수인분당선",
  "1077": "신분당선",
  "1081": "경강선",
  "1032": "GTX-A",
  "1092": "우이신설선",
  "1093": "서해선",
  "1094": "신림선"
};

function safeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function showStatus(title, message, icon = "🚇") {
  statusPanel.hidden = false;
  statusPanel.innerHTML = `
    <div class="empty-icon">${safeText(icon)}</div>
    <strong>${safeText(title)}</strong>
    <p>${safeText(message)}</p>
  `;
}

function getApiResult(data) {
  return data?.RESULT || data?.result || null;
}

function getApiCode(result) {
  return result?.CODE || result?.code || "";
}

function getApiMessage(result) {
  return result?.MESSAGE || result?.message || "";
}

function isAcceptedApiCode(code) {
  return !code || code === "INFO-000" || code === "INFO-200";
}

function lineName(item) {
  return (
    lineNames[String(item.subwayId)] ||
    item.subwayNm ||
    item.trainLineNm?.split(" - ")[0] ||
    "수도권 전철"
  );
}

/**
 * 서울시 API의 운행 상태 메시지를 공통 상태로 변환합니다.
 */
function getArrivalStatus(message) {
  const text = String(message || "");

  if (text.includes("도착")) return "arrived";
  if (text.includes("출발")) return "departed";

  if (
    text.includes("진입") ||
    text.includes("접근") ||
    text.includes("전역")
  ) {
    return "approaching";
  }

  return "unknown";
}

/**
 * 서울시 API 응답을 공통 도착정보 형식으로 변환합니다.
 */
function normalizeSeoulArrival(item) {
  const direction =
    item.updnLine === "0"
      ? "up"
      : item.updnLine === "1"
        ? "down"
        : "unknown";

  const normalized = normalizeArrival({
    providerId: SEOUL_PROVIDER.id,
    stationName: item.statnNm || "",
    lineName: lineName(item),
    direction,
    destination: item.bstatnNm || "",
    trainNumber: item.btrainNo || item.trainNo || null,
    arrivalSeconds: item.barvlDt,
    arrivalMessage: item.arvlMsg2 || "도착 정보 확인",
    status: getArrivalStatus(item.arvlMsg2),
    observedAt: item.recptnDt || null
  });

  return {
    ...item,
    normalized
  };
}

function arrivalLabel(item) {
  const seconds = item.normalized?.arrivalSeconds;

  if (seconds !== null && seconds !== undefined) {
    if (seconds < 60) return "곧 도착";

    return `${Math.floor(seconds / 60)}분 ${seconds % 60}초 후`;
  }

  return item.normalized?.arrivalMessage || "도착 정보 확인";
}

function updateStationCatalog(items) {
  const stationNames = [
    ...new Set(items.map((item) => item.statnNm).filter(Boolean))
  ].sort((a, b) => a.localeCompare(b, "ko"));

  let datalist = $("#station-options");

  if (!datalist) {
    datalist = document.createElement("datalist");
    datalist.id = "station-options";
    document.body.appendChild(datalist);
  }

  datalist.innerHTML = stationNames
    .map((name) => `<option value="${safeText(name)}"></option>`)
    .join("");

  stationInput.setAttribute("list", datalist.id);
}

function renderArrivals() {
  const query = currentStation.trim().replace(/역$/, "");
  const selectedLine = lineFilter.value;

  const visible = cachedArrivals.filter((item) => {
    const stationMatches =
      !query || String(item.statnNm || "").includes(query);

    const lineMatches =
      selectedLine === "all" ||
      String(item.subwayId) === selectedLine;

    return stationMatches && lineMatches;
  });

  arrivalList.innerHTML = "";

  if (!visible.length) {
    showStatus(
      "도착 정보가 없습니다",
      `${query ? `${query}역에서` : "현재"} 선택한 조건의 도착정보가 없거나, 해당 역이 서울시 API 제공 범위 밖일 수 있습니다.`,
      "ⓘ"
    );
    return;
  }

  statusPanel.hidden = true;

  visible.sort((a, b) => {
    const lineComparison = lineName(a).localeCompare(lineName(b), "ko");

    if (lineComparison !== 0) return lineComparison;

    const aSeconds = a.normalized?.arrivalSeconds ?? 999999;
    const bSeconds = b.normalized?.arrivalSeconds ?? 999999;

    return aSeconds - bSeconds;
  });

  for (const item of visible) {
    const arrival = item.normalized;

    const direction =
      arrival.direction === "up"
        ? "상행·내선"
        : arrival.direction === "down"
          ? "하행·외선"
          : "";

    const detail = [
      direction,
      arrival.arrivalMessage,
      item.btrainSttus,
      arrival.trainNumber ? `열차 ${arrival.trainNumber}` : ""
    ].filter(Boolean).join(" · ");

    const destination =
      arrival.destination || "행선지 정보 없음";

    const card = document.createElement("article");
    card.className = "arrival-card";

    card.innerHTML = `
      <div>
        <span class="line-tag">${safeText(arrival.lineName)}</span>
      </div>
      <div class="arrival-main">
        <strong>
          ${safeText(arrival.stationName || query)}역 ·
          ${safeText(item.trainLineNm || destination)}
        </strong>
        <span>${safeText(detail || "실시간 운행 정보")}</span>
      </div>
      <div class="arrival-time">
        <b>${safeText(arrivalLabel(item))}</b>
        <span>${safeText(item.arvlMsg3 || "도착 예정")}</span>
      </div>
    `;

    arrivalList.appendChild(card);
  }
}

async function requestArrivalPage(key, start, end) {
  const url =
    `${API_BASE}/${encodeURIComponent(key)}` +
    `/json/realtimeStationArrival/ALL/${start}/${end}`;

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`API 요청 오류 (HTTP ${response.status})`);
  }

  const data = await response.json();
  const result = getApiResult(data);
  const code = getApiCode(result);

  if (!isAcceptedApiCode(code)) {
    throw new Error(getApiMessage(result) || `API 오류 (${code})`);
  }

  return data;
}

async function fetchAllArrivals() {
  const key = localStorage.getItem(API_KEY_STORAGE) || "";
  const sequence = ++requestSequence;

  if (!key) {
    showStatus(
      "실시간 API 인증키를 등록해 주세요",
      "우측 상단 설정에서 서울 열린데이터광장 인증키를 입력해 주세요.",
      "🔑"
    );

    refreshButton.disabled = false;

    if (!settingsDialog.open) {
      settingsDialog.showModal();
    }

    return;
  }

  refreshButton.disabled = true;

  showStatus(
    "도착정보를 불러오는 중입니다",
    `${SEOUL_PROVIDER.name} 실시간 도착정보 API를 조회하고 있습니다.`,
    "⏳"
  );

  try {
    const firstPage = await requestArrivalPage(key, 1, PAGE_SIZE);

    let items = firstPage.realtimeArrivalList || [];
    const total = Number(firstPage.list_total_count || items.length);

    for (
      let start = PAGE_SIZE + 1;
      start <= total;
      start += PAGE_SIZE
    ) {
      const end = Math.min(start + PAGE_SIZE - 1, total);
      const page = await requestArrivalPage(key, start, end);

      items = items.concat(page.realtimeArrivalList || []);
    }

    if (sequence !== requestSequence) return;

    // 서울시 API 응답을 공통 형식으로 변환합니다.
    cachedArrivals = items.map(normalizeSeoulArrival);

    updateStationCatalog(items);

    if (currentStation) {
      renderArrivals();
    } else {
      showStatus(
        "역 이름을 검색해 주세요",
        `서울시 API 응답 ${items.length.toLocaleString("ko-KR")}건을 불러왔습니다. 검색창에서 역을 검색할 수 있습니다.`,
        "🔎"
      );
    }

    updatedAt.textContent =
      `마지막 조회: ${new Date().toLocaleTimeString("ko-KR")} · ` +
      `${items.length.toLocaleString("ko-KR")}건`;

    refreshButton.disabled = false;

    clearInterval(refreshTimer);
    refreshTimer = setInterval(fetchAllArrivals, REFRESH_INTERVAL);
  } catch (error) {
    if (sequence !== requestSequence) return;

    showStatus(
      "실시간 정보를 가져오지 못했습니다",
      `${error.message || "요청 중 오류가 발생했습니다."} 인증키 승인 상태와 API 연결을 확인해 주세요.`,
      "⚠️"
    );

    refreshButton.disabled = false;
  }
}

function searchStation(value) {
  currentStation = value.trim().replace(/역$/, "");

  resultTitle.textContent = currentStation
    ? `${currentStation}역 도착 정보`
    : "역을 검색해 주세요";

  if (!cachedArrivals.length) {
    fetchAllArrivals();
  } else {
    renderArrivals();
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const value = stationInput.value.trim();

  if (!value) {
    stationInput.focus();
    return;
  }

  searchStation(value);
});

document.querySelectorAll("[data-station]").forEach((button) => {
  button.addEventListener("click", () => {
    stationInput.value = button.dataset.station;
    searchStation(button.dataset.station);
  });
});

lineFilter.addEventListener("change", () => {
  if (cachedArrivals.length) {
    renderArrivals();
  }
});

refreshButton.addEventListener("click", fetchAllArrivals);

$("#settings-open").addEventListener("click", () => {
  apiKeyInput.value = localStorage.getItem(API_KEY_STORAGE) || "";

  airportApiKeyInput.value =
    localStorage.getItem(AIRPORT_API_KEY_STORAGE) || "";

  settingsDialog.showModal();
});

$("#save-key").addEventListener("click", () => {
  const key = apiKeyInput.value.trim();
  const airportKey = airportApiKeyInput.value.trim();

  if (key) {
    localStorage.setItem(API_KEY_STORAGE, key);
  } else {
    localStorage.removeItem(API_KEY_STORAGE);
  }

  if (airportKey) {
    localStorage.setItem(AIRPORT_API_KEY_STORAGE, airportKey);
  } else {
    localStorage.removeItem(AIRPORT_API_KEY_STORAGE);
  }

  settingsDialog.close();
  cachedArrivals = [];
  fetchAllArrivals();
});

$("#clear-key").addEventListener("click", () => {
  localStorage.removeItem(API_KEY_STORAGE);
  localStorage.removeItem(AIRPORT_API_KEY_STORAGE);

  cachedArrivals = [];

  apiKeyInput.value = "";
  airportApiKeyInput.value = "";

  apiTestResult.textContent =
    "서울시와 공항철도 인증키를 모두 삭제했습니다.";

  apiTestResult.dataset.state = "";
});

function getTodayDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}${month}${day}`;
}

async function requestAirportRailroad(trainClsf) {
  const key =
    airportApiKeyInput.value.trim() ||
    localStorage.getItem(AIRPORT_API_KEY_STORAGE) ||
    "";

  if (!key) {
    throw new Error("공항철도 인증키를 입력해 주세요.");
  }

  const params = new URLSearchParams({
    serviceKey: key,
    trainClsf,
    drvDt: getTodayDate(),
    pageNo: "1",
    numOfRows: "10",
    type: "json"
  });

  const response = await fetch(
    `${AIRPORT_API_BASE}?${params.toString()}`
  );

  if (!response.ok) {
    throw new Error(`공항철도 API 오류 (HTTP ${response.status})`);
  }

  return await response.json();
}

async function testAirportRailroadApi() {
  apiTestButton.disabled = true;

  apiTestResult.textContent =
    "공항철도 일반열차와 직통열차 API에 연결하고 있습니다...";

  apiTestResult.dataset.state = "";

  try {
    const [commuter, express] = await Promise.all([
      requestAirportRailroad("Comm"),
      requestAirportRailroad("Dirc")
    ]);

    console.log("일반열차 API 응답:", commuter);
    console.log("직통열차 API 응답:", express);

    const commuterCode = commuter.response?.header?.resultCode;
    const expressCode = express.response?.header?.resultCode;

    if (commuterCode !== "00" || expressCode !== "00") {
      throw new Error(
        `일반열차: ${commuter.response?.header?.resultMsg || "응답 오류"} / ` +
        `직통열차: ${express.response?.header?.resultMsg || "응답 오류"}`
      );
    }

    apiTestResult.textContent =
      `일반열차 응답코드: ${commuterCode ?? "확인 필요"} · ` +
      `직통열차 응답코드: ${expressCode ?? "확인 필요"}`;

    apiTestResult.dataset.state = "success";

  } catch (error) {
    apiTestResult.textContent =
      `공항철도 연결 실패: ${error.message}`;

    apiTestResult.dataset.state = "error";

  } finally {
    apiTestButton.disabled = false;
  }
}

async function testSeoulApi() {
  const key =
    apiKeyInput.value.trim() ||
    localStorage.getItem(API_KEY_STORAGE) ||
    "";

  if (!key) {
    apiTestResult.textContent =
      "먼저 서울시 인증키를 입력하거나 저장해 주세요.";

    apiTestResult.dataset.state = "error";
    return;
  }

  apiTestButton.disabled = true;

  apiTestResult.textContent =
    "서울시 전체 조회 API에 연결하고 있습니다...";

  apiTestResult.dataset.state = "";

  try {
    const data = await requestArrivalPage(key, 1, 20);

    const items = data.realtimeArrivalList || [];
    const total = Number(data.list_total_count || items.length);

    apiTestResult.textContent =
      `연결 성공 · 첫 응답 ${items.length}건 · API 전체 건수 ${total}건. ` +
      "이 테스트는 서울시 API 연결만 확인하며, 수도권 전체 역의 제공 여부를 확인하는 테스트는 아닙니다.";

    apiTestResult.dataset.state = "success";

  } catch (error) {
    apiTestResult.textContent =
      `연결 실패: ${error.message || "요청 중 오류가 발생했습니다."} ` +
      "인증키 승인 상태와 브라우저 네트워크를 확인해 주세요.";

    apiTestResult.dataset.state = "error";

  } finally {
    apiTestButton.disabled = false;
  }
}

apiTestButton.addEventListener("click", testAirportRailroadApi);
