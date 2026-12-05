const API_BASE = "https://swopenAPI.seoul.go.kr/api/subway";
const $ = (selector) => document.querySelector(selector);
const form = $("#search-form"), stationInput = $("#station-input"), lineFilter = $("#line-filter");
const statusPanel = $("#status"), arrivalList = $("#arrival-list"), resultTitle = $("#result-title");
const refreshButton = $("#refresh-button"), updatedAt = $("#updated-at"), settingsDialog = $("#settings-dialog");
let currentStation = "", refreshTimer = null, requestSequence = 0, cachedArrivals = [];
const lineNames = {"1001":"1호선","1002":"2호선","1003":"3호선","1004":"4호선","1005":"5호선","1006":"6호선","1007":"7호선","1008":"8호선","1009":"9호선","1061":"중앙선","1063":"경의중앙선","1065":"공항철도","1067":"경춘선","1075":"수인분당선","1077":"신분당선","1081":"경강선","1032":"GTX-A","1092":"우이신설선","1093":"서해선","1094":"신림선"};
function showStatus(title,message,icon="🚇"){statusPanel.hidden=false;statusPanel.innerHTML=`<div class="empty-icon">${icon}</div><strong>${title}</strong><p>${message}</p>`;}
function safeText(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function lineName(item){return lineNames[String(item.subwayId)]||item.subwayNm||item.trainLineNm?.split(" - ")[0]||"수도권 전철";}
function arrivalLabel(item){const seconds=Number(item.barvlDt);if(Number.isFinite(seconds)&&seconds>=0){if(seconds<60)return "곧 도착";return `${Math.floor(seconds/60)}분 ${seconds%60}초 후`;}return item.arvlMsg2||"도착 정보 확인";}
function updateStationCatalog(items){const names=[...new Set(items.map(x=>x.statnNm).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ko"));let list=$("#station-options");if(!list){list=document.createElement("datalist");list.id="station-options";document.body.appendChild(list);stationInput.setAttribute("list","station-options");}list.innerHTML=names.map(n=>`<option value="${safeText(n)}"></option>`).join("");}
function renderArrivals(){const query=currentStation.trim().replace(/역$/,"");const selected=lineFilter.value;const visible=cachedArrivals.filter(x=>(!query||String(x.statnNm||"").includes(query))&&(selected==="all"||String(x.subwayId)===selected));arrivalList.innerHTML="";if(!visible.length){showStatus("도착 정보가 없습니다",`${query?query+"역에서":"현재"} 선택한 조건의 도착정보가 없거나 서울시 API 제공 범위 밖일 수 있습니다.`,"ⓘ");return;}statusPanel.hidden=true;visible.sort((a,b)=>lineName(a).localeCompare(lineName(b),"ko")||Number(a.barvlDt||999999)-Number(b.barvlDt||999999));for(const item of visible){const direction=item.updnLine==="0"?"상행·내선":item.updnLine==="1"?"하행·외선":"";const detail=[direction,item.arvlMsg2,item.btrainSttus,item.trainNo?`열차 ${item.trainNo}`:""].filter(Boolean).join(" · ");const card=document.createElement("article");card.className="arrival-card";card.innerHTML=`<div><span class="line-tag">${safeText(lineName(item))}</span></div><div class="arrival-main"><strong>${safeText(item.statnNm||query)}역 · ${safeText(item.trainLineNm||item.bstatnNm||"행선지 정보 없음")}</strong><span>${safeText(detail||"실시간 운행 정보")}</span></div><div class="arrival-time"><b>${safeText(arrivalLabel(item))}</b><span>${safeText(item.arvlMsg3||"도착 예정")}</span></div>`;arrivalList.appendChild(card);}}
async function fetchAllArrivals(){const key=localStorage.getItem("metroSeoulApiKey")||"";const seq=++requestSequence;if(!key){showStatus("실시간 API 인증키를 등록해 주세요","우측 상단 설정에서 서울 열린데이터광장 인증키를 입력해 주세요.","🔑");refreshButton.disabled=false;settingsDialog.showModal();return;}refreshButton.disabled=true;showStatus("전체 역 도착정보를 불러오는 중입니다","서울시 실시간 도착정보 일괄 API를 조회하고 있습니다.","⏳");try{const size=1000;const getPage=async(start,end)=>{const url=`${API_BASE}/${encodeURIComponent(key)}/json/realtimeStationArrival/ALL/${start}/${end}`;const response=await fetch(url);if(!response.ok)throw new Error(`API 요청 오류 (${response.status})`);return response.json();};const first=await getPage(1,size);const result=first.RESULT||first.result;const code=result?.CODE||result?.code;if(code&&code!=="INFO-000")throw new Error(result?.MESSAGE||result?.message||`API 오류 (${code})`);let items=first.realtimeArrivalList||[];const total=Number(first.list_total_count||items.length);for(let start=size+1;start<=total;start+=size){const data=await getPage(start,Math.min(start+size-1,total));const pageResult=data.RESULT||data.result;const pageCode=pageResult?.CODE||pageResult?.code;if(pageCode&&pageCode!=="INFO-000")throw new Error(pageResult?.MESSAGE||pageResult?.message||`API 오류 (${pageCode})`);items=items.concat(data.realtimeArrivalList||[]);}if(seq!==requestSequence)return;cachedArrivals=items;updateStationCatalog(items);if(currentStation)renderArrivals();else showStatus("역 이름을 검색해 주세요",`실시간 도착정보 ${items.length.toLocaleString("ko-KR")}건을 불러왔습니다. 검색창에서 역을 선택할 수 있습니다.`,"🔎");updatedAt.textContent=`마지막 조회: ${new Date().toLocaleTimeString("ko-KR")} · ${items.length.toLocaleString("ko-KR")}건`;refreshButton.disabled=false;clearInterval(refreshTimer);refreshTimer=setInterval(fetchAllArrivals,60000);}catch(error){if(seq!==requestSequence)return;showStatus("실시간 정보를 가져오지 못했습니다",`${error.message}. 인증키와 API 이용 상태를 확인해 주세요.`,"⚠️");refreshButton.disabled=false;}}
function searchStation(value){currentStation=value.trim().replace(/역$/,"");resultTitle.textContent=currentStation?`${currentStation}역 도착 정보`:"역을 검색해 주세요";if(!cachedArrivals.length)fetchAllArrivals();else renderArrivals();}
form.addEventListener("submit",e=>{e.preventDefault();const value=stationInput.value.trim();if(!value){stationInput.focus();return;}searchStation(value);});
document.querySelectorAll("[data-station]").forEach(button=>button.addEventListener("click",()=>{stationInput.value=button.dataset.station;searchStation(button.dataset.station);}));
lineFilter.addEventListener("change",()=>{if(cachedArrivals.length)renderArrivals();});
refreshButton.addEventListener("click",fetchAllArrivals);
$("#settings-open").addEventListener("click",()=>{$("#api-key").value=localStorage.getItem("metroSeoulApiKey")||"";settingsDialog.showModal();});
$("#save-key").addEventListener("click",()=>{const key=$("#api-key").value.trim();if(key)localStorage.setItem("metroSeoulApiKey",key);else localStorage.removeItem("metroSeoulApiKey");settingsDialog.close();cachedArrivals=[];fetchAllArrivals();});
$("#clear-key").addEventListener("click",()=>{localStorage.removeItem("metroSeoulApiKey");cachedArrivals=[];$("#api-key").value="";});

async function testSeoulApi() {
  const key = $("#api-key").value.trim() || localStorage.getItem("metroSeoulApiKey") || "";
  const output = $("#api-test-result");
  const button = $("#test-api");
  if (!key) {
    output.textContent = "먼저 서울시 인증키를 입력하거나 저장해 주세요.";
    return;
  }
  button.disabled = true;
  output.textContent = "서울역 및 광명역 응답을 확인하고 있습니다...";
  const checkStation = async (station) => {
    const url = `${API_BASE}/${encodeURIComponent(key)}/json/realtimeStationArrival/1/20/${encodeURIComponent(station)}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${station}: HTTP ${response.status}`);
    const data = await response.json();
    const result = data.RESULT || data.result;
    const code = result?.CODE || result?.code;
    if (code && code !== "INFO-000" && code !== "INFO-200") {
      throw new Error(`${station}: ${result?.MESSAGE || result?.message || code}`);
    }
    return { count: (data.realtimeArrivalList || []).length, code: code || "INFO-000" };
  };
  try {
    const [seoul, gwangmyeong] = await Promise.all([
      checkStation("서울"),
      checkStation("광명")
    ]);
    output.textContent =
      `서울역: 정상 응답(${seoul.count}건) · 광명역: ${gwangmyeong.count ? `응답 ${gwangmyeong.count}건` : "도착정보 없음"} · 서울시 API의 공식 공간 범위는 서울시이므로 광명 등 서울 외 구간은 미제공 대상입니다. 이 테스트는 서울시 API 연결만 검증하며, 수도권 외부 API 연결 성공을 의미하지 않습니다.`;
    output.dataset.state = "success";
  } catch (error) {
    output.textContent = `연결 실패: ${error.message}. 인증키 승인 상태와 브라우저 네트워크를 확인해 주세요.`;
    output.dataset.state = "error";
  } finally {
    button.disabled = false;
  }
}
$("#test-api").addEventListener("click", testSeoulApi);
