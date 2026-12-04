import { Component, ViewChild } from '@angular/core';
import { Ticket } from '../../../core/services/api.service';
import { TicketValidatorComponent, ValidationOverlayState } from '../../../shared/components/ticket-validator/ticket-validator.component';

export type { ValidationOverlayState };

@Component({
  selector: 'app-validate-food',
  standalone: true,
  imports: [TicketValidatorComponent],
  templateUrl: './validate-food.component.html',
  styleUrl: './validate-food.component.css'
})
export class ValidateFoodComponent {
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

  searchByCode(): void {
    this.validator.searchByCode();
  }

  validateFoodDirect(ticket: Ticket): void {
    this.validator.validateDirect(ticket);
  }
}
