/**
 * RFC 7807 Problem Details representation for standardized HTTP error responses.
 */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance?: string;
  errors?: Record<string, unknown>;
}

export function createProblemDetails(
  status: number,
  title: string,
  detail: string,
  type = 'about:blank',
  errors?: Record<string, unknown>,
): ProblemDetails {
  return {
    type,
    title,
    status,
    detail,
    ...(errors ? { errors } : {}),
  };
}

