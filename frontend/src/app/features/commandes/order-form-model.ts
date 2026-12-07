import { FormControl, FormGroup, Validators, type ValidatorFn } from '@angular/forms';
import type { Order, OrderEstimateRequest, OrderPriority, UpdateOrderRequest } from '../../core/models/api.models';
import { orderPriorities, parseDate } from './order-view';

const requiredText: ValidatorFn = control => String(control.value).trim() ? null : { required: true };
const positive: ValidatorFn = control => control.value === null || Number.isFinite(control.value) && control.value > 0
  ? null : { positive: true };
const localDateTime: ValidatorFn = control => !control.value
  || /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?$/.test(control.value)
    && parseDate(control.value.slice(0, 10)) ? null : { dateTime: true };

export function makeOrderForm(order?: Order) {
  const text = (value = '') => new FormControl(value, { nonNullable: true, validators: [requiredText, Validators.maxLength(255)] });
  const amount = (value?: number) => new FormControl(value ?? null, [Validators.required, positive]);
  return new FormGroup({
    clientId: new FormControl({ value: order?.clientId ?? null, disabled: !!order }, Validators.required),
    adresseEnlevement: text(order?.adresseEnlevement),
    adresseLivraison: text(order?.adresseLivraison),
    poids: amount(order?.poids),
    volume: amount(order?.volume),
    priorite: new FormControl<OrderPriority>(order?.priorite ?? 'NORMALE', {
      nonNullable: true,
      validators: [control => orderPriorities.includes(control.value) ? null : { required: true }],
    }),
    distance: amount(order?.distance),
    zone: text(order?.zone),
    datePrevue: new FormControl(order?.datePrevue.slice(0, 16) ?? '', {
      nonNullable: true, validators: [Validators.required, localDateTime],
    }),
  });
}

export type OrderForm = ReturnType<typeof makeOrderForm>;
export type OrderFormValue = ReturnType<OrderForm['getRawValue']>;
export type OrderField = keyof OrderFormValue;

export function estimatePayload(value: OrderFormValue): OrderEstimateRequest | undefined {
  const { distance, poids, volume, priorite } = value;
  if (distance === null || poids === null || volume === null ||
      ![distance, poids, volume].every(n => Number.isFinite(n) && n > 0) || !orderPriorities.includes(priorite)) return;
  return { distance, poids, volume, priorite };
}

export function orderPayload(value: OrderFormValue, order?: Order): UpdateOrderRequest | undefined {
  const pricing = estimatePayload(value);
  if (!pricing) return;
  return {
    ...pricing,
    adresseEnlevement: value.adresseEnlevement.trim(),
    adresseLivraison: value.adresseLivraison.trim(),
    zone: value.zone.trim(),
    datePrevue: order && value.datePrevue === order.datePrevue.slice(0, 16) ? order.datePrevue : value.datePrevue,
  };
}

export function editableOrder(status: string): boolean {
  return status === 'CREEE';
}
