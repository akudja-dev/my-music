import type { components } from "./schema"

/**
 * Бэкенд отдаёт ответы и события целиком: FastAPI сериализует все поля, даже
 * со значением по умолчанию, а в схеме такие поля необязательны. Поэтому типы
 * ответов и событий делаются обязательными на всю глубину.
 */
export type DeepRequired<T> = T extends (infer U)[]
  ? DeepRequired<U>[]
  : T extends object
    ? { [K in keyof T]-?: DeepRequired<T[K]> }
    : T

type Schemas = components["schemas"]

export type Schema<K extends keyof Schemas> = DeepRequired<Schemas[K]>

export type Settings = Schema<"Settings">
export type Job = Schema<"Job">
export type JobItem = Schema<"JobItem">
export type JobProgress = Schema<"JobProgressEvent">
export type DecisionSummary = Schema<"DecisionSummary">
export type ErrorInfo = Schema<"ErrorInfo">
export type Health = Schema<"Health">
export type EventPayloads = Schema<"EventPayloads">
export type EventType = keyof EventPayloads
export type Notice = EventPayloads["notice"]
