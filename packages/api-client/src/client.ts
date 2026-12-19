import { ApiError, ApiResponse } from '@decuise/shared-types';

export class DecuiseApiError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: Record<string, unknown>;

  constructor(status: number, error: ApiError) {
    super(error.message);
    this.name = 'DecuiseApiError';
    this.status = status;
    this.code = error.code;
    this.details = error.details;
  }
}

export type TokenProvider = () => Promise<string | null>;

export class ApiClient {
  private readonly baseUrl: string;
  private getToken: TokenProvider;

  constructor(baseUrl: string, getToken: TokenProvider) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.getToken = getToken;
  }

  public setTokenProvider(provider: TokenProvider): void {
    this.getToken = provider;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    headers?: Record<string, string>
  ): Promise<ApiResponse<T>> {
    const token = await this.getToken();
    const requestHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      ...headers,
    };

    if (token) {
      requestHeaders['Authorization'] = `Bearer ${token}`;
    }

    const url = `${this.baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
    const response = await fetch(url, {
      method,
      credentials: 'include',
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const text = await response.text();
    let parsed: ApiResponse<T>;
    try {
      parsed = text ? (JSON.parse(text) as ApiResponse<T>) : { success: response.ok };
    } catch {
      throw new DecuiseApiError(response.status, {
        code: 'INVALID_RESPONSE',
        message: text || `HTTP ${response.status}`,
      });
    }

    if (!response.ok || !parsed.success) {
      throw new DecuiseApiError(
        response.status,
        parsed.error ?? {
          code: 'REQUEST_FAILED',
          message: `Request failed with status ${response.status}`,
        }
      );
    }

    return parsed;
  }

  public get<T>(path: string, query?: Record<string, string | number | boolean | undefined>) {
    let fullPath = path;
    if (query) {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== '') {
          params.set(k, String(v));
        }
      }
      const qs = params.toString();
      if (qs) {
        fullPath += (path.includes('?') ? '&' : '?') + qs;
      }
    }
    return this.request<T>('GET', fullPath);
  }

  public post<T>(path: string, body?: unknown, headers?: Record<string, string>) {
    return this.request<T>('POST', path, body, headers);
  }

  public put<T>(path: string, body?: unknown) {
    return this.request<T>('PUT', path, body);
  }

  public patch<T>(path: string, body?: unknown) {
    return this.request<T>('PATCH', path, body);
  }

  public delete<T>(path: string) {
    return this.request<T>('DELETE', path);
  }
}
