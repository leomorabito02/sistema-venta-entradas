import { Component, EventEmitter, Input, Output, OnChanges, SimpleChanges, ChangeDetectorRef, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import QRCode from 'qrcode';
import { Ticket } from '../../../core/models/api.models';

@Component({
  selector: 'app-ticket-detail-modal',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ticket-detail-modal.component.html',
  styleUrl: './ticket-detail-modal.component.css'
})
export class TicketDetailModalComponent implements OnChanges {
  @Input() isOpen = false;
  @Input() ticket: Ticket | null = null;
  @Input() allowAnnul = false;
  @Input() authorizing = false;
  @Input() copied = false;

  @Output() closed = new EventEmitter<void>();
  @Output() authorizeEntry = new EventEmitter<void>();
  @Output() copyUrl = new EventEmitter<Ticket>();
  @Output() annulRequested = new EventEmitter<Ticket>();

  private readonly cdr = inject(ChangeDetectorRef);

  qrDataUrl = signal<string | null>(null);

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['ticket'] || changes['isOpen']) {
      if (this.isOpen && this.ticket?.publicToken) {
        this.generateQrCode(this.ticket);
      } else if (!this.isOpen) {
        this.qrDataUrl.set(null);
      }
    }
  }

  private generateQrCode(ticket: Ticket): void {
    const fullUrl = `${window.location.origin}/tickets/public/${ticket.publicToken}`;
    const qrFn = QRCode.toDataURL || (QRCode as any).default?.toDataURL;
    if (typeof qrFn !== 'function') {
      return;
    }

    qrFn(fullUrl, {
      width: 220,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#1a101f', light: '#ffffff' }
    })
      .then((url: string) => {
        this.qrDataUrl.set(url);
        this.cdr.detectChanges();
      })
      .catch((err: unknown) => console.error('Error generating detail QR code:', err));
  }

  formatStatus(status?: string): string {
    return status ? status.replaceAll('_', ' ') : '';
  }

  formatType(type?: string): string {
    return type ? type.replaceAll('_', ' ') : '';
  }
}
