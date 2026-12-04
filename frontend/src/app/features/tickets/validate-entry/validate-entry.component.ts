import { Component, ViewChild } from '@angular/core';
import { Ticket } from '../../../core/services/api.service';
import { TicketValidatorComponent, ValidationOverlayState } from '../../../shared/components/ticket-validator/ticket-validator.component';

export type { ValidationOverlayState };

@Component({
  selector: 'app-validate-entry',
  standalone: true,
  imports: [TicketValidatorComponent],
  templateUrl: './validate-entry.component.html',
  styleUrl: './validate-entry.component.css'
})
export class ValidateEntryComponent {
  @ViewChild(TicketValidatorComponent, { static: true }) validator!: TicketValidatorComponent;

  get fourDigitInput(): string {
    return this.validator.fourDigitInput;
  }

  set fourDigitInput(value: string) {
    this.validator.fourDigitInput = value;
  }

  validationOverlay(): ValidationOverlayState | null {
    return this.validator.validationOverlay();
  }

  appendDigit(digit: string): void {
    this.validator.appendDigit(digit);
  }

  searchByCode(): void {
    this.validator.searchByCode();
  }

  dismissOverlay(): void {
    this.validator.dismissOverlay();
  }

  validateTicketDirect(ticket: Ticket): void {
    this.validator.validateDirect(ticket);
  }
}
