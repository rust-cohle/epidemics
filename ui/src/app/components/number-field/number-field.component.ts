import { Component, EventEmitter, Input, Output } from '@angular/core';

/**
 * Editable numeric value displayed next to a slider label. Committing a value
 * (blur or Enter) clamps it to [min, max] and emits valueChange; invalid input
 * reverts to the current value. The slider and this field stay in sync through
 * the parent's bound value.
 */
@Component({
  standalone: false,
  selector: 'app-number-field',
  template: `
    <input #inp type="number" class="number-field"
      [value]="value"
      [min]="min" [max]="max" [step]="step"
      [disabled]="disabled"
      (change)="onChange(inp)"
      (keydown.enter)="inp.blur()">
  `,
  styles: [`
    .number-field {
      width: 64px;
      background: #1e1e2e;
      border: 1px solid #2a2a3e;
      border-radius: 4px;
      color: #e0e0e0;
      font-size: 11px;
      font-weight: 600;
      text-align: right;
      padding: 2px 6px;
      outline: none;
      -moz-appearance: textfield;
      appearance: textfield;
    }
    .number-field::-webkit-outer-spin-button,
    .number-field::-webkit-inner-spin-button {
      -webkit-appearance: none;
      margin: 0;
    }
    .number-field:focus {
      border-color: #7aa2f7;
    }
    .number-field:disabled {
      opacity: 0.4;
    }
  `]
})
export class NumberFieldComponent {
  @Input() value: number = 0;
  @Input() min: number = 0;
  @Input() max: number = 100;
  @Input() step: number | string = 'any';
  @Input() disabled: boolean = false;
  @Output() valueChange = new EventEmitter<number>();

  onChange(input: HTMLInputElement): void {
    const raw = parseFloat(input.value);
    if (isNaN(raw)) {
      input.value = String(this.value);
      return;
    }

    const clamped = Math.min(this.max, Math.max(this.min, raw));
    input.value = String(clamped);
    this.valueChange.emit(clamped);
  }
}
