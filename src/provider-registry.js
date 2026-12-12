
/**
 * 실시간 도착정보 제공기관 레지스트리
 *
 * 'active'는 실제 실시간 도착 API를 연결하고 검증한 경우에만 사용합니다.
 * 시간표/역목록 API를 실시간 도착정보 API로 간주하지 않습니다.
 */
export const PROVIDERS = {
  // 서울특별시 열린데이터광장
  seoulOpenData: {
    id: "seoul-open-data",
    name: "서울특별시 열린데이터광장",
    status: "active",
    scope: "서울시 공간 범위",
    dataset: "서울시 지하철 실시간 도착정보(일괄, OA-15799)",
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
    name: "한국철도공사",
    status: "pending-verification",
    note:
      "실시간 도시철도 도착정보로 직접 사용할 수 있는 공식 API의 제공 범위와 명세 확인 필요"
  },

  // 인천교통공사
  incheon: {
    id: "incheon-transit",
    name: "인천교통공사",
    status: "pending-verification",
    note:
      "실시간 도착정보 API의 공식 제공 여부, 인증 및 이용 조건 확인 필요"
  },

  // 공항철도
  airportRailroad: {
    id: "airport-railroad",
    name: "공항철도",
    status: "pending-verification",
    scope: "서울역 ~ 인천공항2터미널역",
    lines: ["공항철도"],
    note:
      "실시간 역별 도착정보의 공식 제공처와 이용 조건 확인 필요"
  },

  // 기타 수도권 도시철도 운영기관
  otherMetro: {
    id: "other-metro-operators",
    name: "기타 수도권 도시철도 운영기관",
    status: "pending-verification",
    note:
      "운영기관별 실시간 도착정보 API 명세 확인 필요"
  }
};

/**
 * 제공기관 상태 조회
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
 * 도착정보 데이터 형식 통일
 *
 * 각 운영기관 어댑터는 아래 형식으로 결과를 반환합니다.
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
 *   status: "approaching" | "arrived" | "departed"
 *           | "scheduled" | "unknown",
 *   observedAt: string | null
 * }
 */

/**
 * 도착정보 정규화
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
  // 도착 예정 시간이 비어 있으면 null 처리
  const normalizedArrivalSeconds =
    arrivalSeconds === null ||
    arrivalSeconds === undefined ||
    arrivalSeconds === ""
      ? null
      : Number.isFinite(Number(arrivalSeconds))
        ? Number(arrivalSeconds)
        : null;

  // 운행 방향 확인
  const normalizedDirection = ["up", "down"].includes(direction)
    ? direction
    : "unknown";

  // 운행 상태 확인
  const allowedStatuses = [
    "approaching",
    "arrived",
    "departed",
    "scheduled",
    "unknown"
  ];

  const normalizedStatus = allowedStatuses.includes(status)
    ? status
    : "unknown";

  return {
    providerId,
    stationName,
    lineName,
    direction: normalizedDirection,
    destination: destination || "행선지 정보 없음",
    trainNumber,
    arrivalSeconds: normalizedArrivalSeconds,
    arrivalMessage,
    status: normalizedStatus,
    observedAt
  };
}
