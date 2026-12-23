export class ErrorResponseDto {
  statusCode!: number;
  /** Stable and machine-readable. The message is for people and may change. */
  code!: string;
  message!: string;
  details?: string[];
  path!: string;
  timestamp!: string;
  requestId!: string;
}
