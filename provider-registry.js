
/**
 * 실시간 도착정보 제공기관 레지스트리
 *
 * active:
 * 실제 실시간 도착 API를 연결하고 검증한 기관
 *
 * pending-verification:
 * 공식 API의 제공 범위와 이용 조건 확인이 필요한 기관
 *
 * 시간표 및 역 목록 API는 실시간 도착정보 API로 간주하지 않습니다.
 */

export const PROVIDERS = {

  // 서울특별시 열린데이터광장
  seoulOpenData: {
    id: "seoul-open-data",
    name: "서울특별시 열린데이터광장",
    status: "active",
    scope: "서울시 공간 범위",
    dataset: "서울시 지하철 실시간 도착정보(일괄, OA-15799)",

    // 서울시 관할 구간에서 조회 대상이 될 수 있는 노선
    // 수도권 전체 구간 제공을 의미하지 않습니다.
    lines: [
      "1호선",
      "2호선",
      "3호선",
      "4호선",
      "5호선",
      "6호선",
      "7호선",
      "8호선",
      "9호선",
      "경의중앙선",
      "수인분당선",
      "경춘선",
      "경강선",
      "공항철도",
      "신분당선",
      "서해선",
      "우이신설선",
      "신림선",
      "GTX-A"
    ],

    endpoint:
      "https://swopenAPI.seoul.go.kr/api/subway/{KEY}/json/realtimeStationArrival/ALL/{START}/{END}",

    documentation:
      "https://data.seoul.go.kr/dataList/OA-15799/A/1/datasetView.do"
  },


  // 한국철도공사
  korail: {
    id: "korail",
    name: "한국철도공사(코레일)",
    status: "pending-verification",

    scope: "수도권 전철 및 광역철도 운영 구간",

    lines: [
      "1호선",
      "3호선",
      "4호선",
      "경의중앙선",
      "수인분당선",
      "경춘선",
      "경강선",
      "서해선"
    ],

    note:
      "실시간 도시철도 도착정보로 직접 사용할 수 있는 공식 API의 제공 범위와 명세 확인 필요"
  },


  // 인천교통공사
  incheon: {
    id: "incheon-transit",
    name: "인천교통공사",
    status: "pending-verification",

    scope: "인천 도시철도 운영 구간",

    lines: [
      "인천 1호선",
      "인천 2호선"
    ],

    note:
      "실시간 도착정보 API의 공식 제공 여부, 인증 및 이용 조건 확인 필요"
  },


  // 공항철도
  airportRailroad: {
    id: "airport-railroad",
    name: "공항철도",
    status: "pending-verification",

    scope: "서울역 ~ 인천국제공항2터미널역",

    lines: [
      "공항철도"
    ],

    note:
      "공항철도 공식 실시간 역별 도착정보 API의 제공 범위와 이용 조건 확인 필요"
  },


  // 기타 수도권 도시철도 운영기관
  otherMetro: {
    id: "other-metro-operators",
    name: "기타 수도권 도시철도 운영기관",
    status: "pending-verification",

    scope: "수도권 도시철도 운영기관별 관할 구간",

    lines: [
      "7호선",
      "신분당선",
      "우이신설선",
      "신림선",
      "GTX-A"
    ],

    note:
      "운영기관별 실시간 도착정보 API 명세와 이용 조건 확인 필요"
  }

};


/**
 * 제공기관 ID로 해당 기관의 정보를 조회합니다.
 *
 * @param {string} providerId
 * @returns {object|null}
 */

export function getProviderStatus(providerId) {

  return (
    Object.values(PROVIDERS).find(
      (provider) => provider.id === providerId
    ) ?? null
  );

}


/**
 * 운영기관별 실시간 도착정보 공통 데이터 형식
 *
 * {
 *   providerId: string,
 *   stationName: string,
 *   lineName: string,
 *   direction: "up" | "down" | "unknown",
 *   destination: string,
 *   trainNumber: string | null,
 *   arrivalSeconds: number | null,
 *   arrivalMessage: string,
 *   status: "approaching" | "arrived" | "departed" | "scheduled" | "unknown",
 *   observedAt: string | null
 * }
 */


/**
 * 운영기관별 도착정보를 공통 형식으로 변환합니다.
 *
 * @param {object} arrival
 * @returns {object}
 */

export function normalizeArrival({

  providerId,
  stationName,
  lineName,
  direction,
  destination,
  trainNumber = null,
  arrivalSeconds = null,
  arrivalMessage = "도착 정보 확인",
  status = "unknown",
  observedAt = null

}) {

  // 도착 예정 시간 검증
  // null 또는 빈 문자열이 0초로 변환되는 문제 방지

  const normalizedArrivalSeconds =
    arrivalSeconds !== null &&
    arrivalSeconds !== undefined &&
    arrivalSeconds !== "" &&
    Number.isFinite(Number(arrivalSeconds))
      ? Number(arrivalSeconds)
      : null;


  // 운행 방향 검증

  const normalizedDirection =
    ["up", "down"].includes(direction)
      ? direction
      : "unknown";


  // 열차 운행 상태 검증

  const allowedStatuses = [
    "approaching",
    "arrived",
    "departed",
    "scheduled",
    "unknown"
  ];

  const normalizedStatus =
    allowedStatuses.includes(status)
      ? status
      : "unknown";


  // 공통 형식 반환

  return {

    providerId:
      providerId || "unknown",

    stationName:
      stationName || "역 정보 없음",

    lineName:
      lineName || "노선 정보 없음",

    direction:
      normalizedDirection,

    destination:
      destination || "행선지 정보 없음",

    trainNumber:
      trainNumber || null,

    arrivalSeconds:
      normalizedArrivalSeconds,

    arrivalMessage:
      arrivalMessage || "도착 정보 확인",

    status:
      normalizedStatus,

    observedAt:
      observedAt || null

  };

}
