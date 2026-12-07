import { HttpParams } from '@angular/common/http';

type ParamValue = string | number | boolean;

export function apiParams(
  values: Readonly<Record<string, ParamValue | readonly string[] | null | undefined>>,
): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(values)) {
    if (value == null) continue;
    if (Array.isArray(value)) {
      for (const entry of value) params = params.append(key, entry);
    } else {
      params = params.set(key, String(value));
    }
  }
  return params;
}
