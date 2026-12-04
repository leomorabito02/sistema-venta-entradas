import { Component, Input, inject, signal, OnDestroy, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import jsQR from 'jsqr';
import { ApiService, Ticket } from '../../../core/services/api.service';

export type TicketValidationType = 'ENTRADA' | 'COMIDA';
type ValidationMode = 'code' | 'qr' | 'search';

export interface ValidationOverlayState {
  type: 'success' | 'food-success' | 'error' | 'warning';
  title: string;
  ticket?: Ticket;
  buyerName?: string;
  sellerName?: string;
  createdAt?: string;
  ticketType?: string;
  entryValidatedAt?: string;
  entryValidatorName?: string;
  foodValidatedAt?: string;
  foodValidatorName?: string;
  pricePaid?: number;
  details?: string;
}

interface ValidatorUiConfig {
  title: string;
  subtitle: string;
  submitLabel: string;
  directActionLabel: string;
  codeLabelId: string;
  sellerSearchId: string;
  buyerSearchId: string;
}

const VALIDATOR_CONFIG: Record<TicketValidationType, ValidatorUiConfig> = {
  ENTRADA: {
    title: 'Validar Entrada',
    subtitle: 'Control de acceso rápido por QR o código de 4 dígitos',
    submitLabel: 'Validar Entrada',
    directActionLabel: 'Ingresar Asistente',
    codeLabelId: 'codeEntryLabel',
    sellerSearchId: 'entrySellerSearch',
    buyerSearchId: 'entryBuyerSearch'
  },
  COMIDA: {
    title: 'Validar Comida',
    subtitle: 'Entrega de porción de comida por QR o código de 4 dígitos',
    submitLabel: 'Validar y Entregar Comida',
    directActionLabel: 'Entregar Comida',
    codeLabelId: 'codeFoodLabel',
    sellerSearchId: 'foodSellerSearch',
    buyerSearchId: 'foodBuyerSearch'
  }
};

@Component({
  selector: 'app-ticket-validator',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ticket-validator.component.html',
  styleUrl: './ticket-validator.component.css'
})
export class TicketValidatorComponent implements OnDestroy {
  @Input() validationType: TicketValidationType = 'ENTRADA';

  private readonly apiService = inject(ApiService);

  @ViewChild('videoElement') videoElement?: ElementRef<HTMLVideoElement>;

  activeMode = signal<ValidationMode>('code');
  fourDigitInput = '';

  sellerNameSearch = '';
  buyerNameSearch = '';

  allTickets = signal<Ticket[]>([]);
  filteredTickets = signal<Ticket[]>([]);
  isSearching = signal(false);

  selectedTicket = signal<Ticket | null>(null);
  loading = signal(false);
  validating = signal(false);

  validationOverlay = signal<ValidationOverlayState | null>(null);

  cameraActive = signal(false);
  cameraError = signal<string | null>(null);
  private mediaStream: MediaStream | null = null;
  private scanAnimFrameId: number | null = null;
  private readonly scanCanvas: HTMLCanvasElement = document.createElement('canvas');
  private readonly scanContext = this.scanCanvas.getContext('2d', { willReadFrequently: true });

  get config(): ValidatorUiConfig {
    return VALIDATOR_CONFIG[this.validationType];
  }

  canDirectValidate(ticket: Ticket): boolean {
    return this.validationType === 'ENTRADA'
      ? ticket.status === 'VENDIDO'
      : ticket.ticketType === 'CON_COMIDA';
  }

  switchMode(mode: ValidationMode): void {
    this.activeMode.set(mode);
    this.dismissOverlay();
    if (mode === 'qr') {
      this.startCamera();
    } else {
      this.stopCamera();
    }
    if (mode === 'search' && this.allTickets().length === 0) {
      this.loadAllTickets();
    }
  }

  appendDigit(digit: string): void {
    if (this.fourDigitInput.length < 4) {
      this.fourDigitInput += digit;
      if (this.fourDigitInput.length === 4) {
        this.searchByCode();
      }
    }
  }

  deleteDigit(): void {
    if (this.fourDigitInput.length > 0) {
      this.fourDigitInput = this.fourDigitInput.slice(0, -1);
    }
  }

  clearDigit(): void {
    this.fourDigitInput = '';
  }

  dismissOverlay(): void {
    this.validationOverlay.set(null);
    this.fourDigitInput = '';
    this.selectedTicket.set(null);
    if (this.activeMode() === 'qr' && !this.cameraActive()) {
      this.startCamera();
    }
  }

  private triggerHaptic(success: boolean): void {
    if (typeof navigator === 'undefined' || !navigator.vibrate) {
      return;
    }
    if (!success) {
      navigator.vibrate([100, 50, 100]);
      return;
    }
    navigator.vibrate(this.validationType === 'COMIDA' ? [150, 50, 150] : 200);
  }

  private formatTicketTypeLabel(ticketType?: string): string {
    return ticketType === 'CON_COMIDA' ? 'CON COMIDA' : 'SIMPLE (Solo Entrada)';
  }

  private buildBaseTicketDetails(ticket?: Ticket): Partial<ValidationOverlayState> {
    if (!ticket) {
      return {};
    }
    return {
      buyerName: ticket.buyerName,
      sellerName: ticket.sellerName,
      createdAt: ticket.createdAt,
      ticketType: this.formatTicketTypeLabel(ticket.ticketType),
      entryValidatedAt: ticket.entryValidatedAt,
      entryValidatorName: ticket.entryValidatorName,
      foodValidatedAt: ticket.foodValidatedAt,
      foodValidatorName: ticket.foodValidatorName,
      pricePaid: ticket.pricePaid
    };
  }

  private handleSuccess(t: Ticket): void {
    this.triggerHaptic(true);
    this.allTickets.update(tickets => tickets.map(item => item.id === t.id ? { ...item, ...t } : item));
    this.onSearchFilterChange();
    const buyerName = t.buyerName || (t.buyer ? `${t.buyer.first_name} ${t.buyer.last_name}` : 'Comprador General');
    const isFood = this.validationType === 'COMIDA';

    this.validationOverlay.set({
      type: isFood ? 'food-success' : 'success',
      title: isFood ? 'Bono validado para retirar comida' : 'La entrada es válida',
      ticket: t,
      buyerName,
      sellerName: t.sellerName || 'Sistema / Vendedor',
      createdAt: t.createdAt,
      ticketType: this.formatTicketTypeLabel(t.ticketType),
      entryValidatedAt: isFood ? t.entryValidatedAt : (t.entryValidatedAt || new Date().toISOString()),
      entryValidatorName: t.entryValidatorName,
      foodValidatedAt: isFood ? (t.foodValidatedAt || new Date().toISOString()) : t.foodValidatedAt,
      foodValidatorName: t.foodValidatorName,
      pricePaid: t.pricePaid
    });
  }

  private handleError(err: any, fallbackTicket?: Ticket): void {
    this.triggerHaptic(false);
    const errorMsg = (err?.error?.error || err?.error?.message || err?.message || '').toLowerCase();

    if (this.validationType === 'COMIDA') {
      this.setFoodErrorOverlay(errorMsg, fallbackTicket);
    } else {
      this.setEntryErrorOverlay(errorMsg, fallbackTicket);
    }
  }

  private setEntryErrorOverlay(errorMsg: string, fallbackTicket?: Ticket): void {
    if (errorMsg.includes('anulad') || fallbackTicket?.status === 'ANULADO') {
      this.validationOverlay.set({
        type: 'error',
        title: 'La entrada está anulada',
        details: 'Este bono fue anulado y no es válido para ingresar.'
      });
      return;
    }

    const alreadyUsed =
      errorMsg.includes('usad') ||
      errorMsg.includes('ingresad') ||
      errorMsg.includes('already') ||
      fallbackTicket?.status === 'USADO_ENTRADA' ||
      fallbackTicket?.status === 'USADO_COMIDA';

    if (alreadyUsed) {
      this.validationOverlay.set({
        type: 'warning',
        title: 'La entrada ya fue utilizada',
        ...this.buildBaseTicketDetails(fallbackTicket),
        details: 'Este bono ya ingresó al evento anteriormente.'
      });
      return;
    }

    this.validationOverlay.set({
      type: 'error',
      title: 'La entrada no es válida',
      details: 'No existe ningún bono registrado con este código o token.'
    });
  }

  private setFoodErrorOverlay(errorMsg: string, fallbackTicket?: Ticket): void {
    const isSimple = fallbackTicket?.ticketType === 'SIMPLE' || errorMsg.includes('simple') || errorMsg.includes('no incluye comida');
    const isAnnulled = fallbackTicket?.status === 'ANULADO' || errorMsg.includes('anulad');
    const notEnteredYet = fallbackTicket?.status === 'VENDIDO' || errorMsg.includes('ingreso') || errorMsg.includes('entrada') || errorMsg.includes('puerta');
    const foodAlreadyDelivered = fallbackTicket?.status === 'USADO_COMIDA' || errorMsg.includes('entregad') || errorMsg.includes('ya retirad');

    if (isAnnulled) {
      this.validationOverlay.set({
        type: 'error',
        title: 'La entrada está anulada',
        details: 'Este bono fue anulado y no es válido para comida.'
      });
      return;
    }

    if (isSimple) {
      this.validationOverlay.set({
        type: 'error',
        title: 'El ticket no incluye comida',
        ...this.buildBaseTicketDetails(fallbackTicket),
        ticketType: 'SIMPLE (Solo Entrada)',
        details: notEnteredYet
          ? 'El ticket no incluye comida y debe validar el ingreso en puerta.'
          : 'Este bono es de tipo SIMPLE y no incluye beneficio de comida.'
      });
      return;
    }

    if (notEnteredYet) {
      this.validationOverlay.set({
        type: 'warning',
        title: 'Debe validar el ingreso',
        ...this.buildBaseTicketDetails(fallbackTicket),
        details: 'El bono debe registrar primero el ingreso en puerta antes de retirar la comida.'
      });
      return;
    }

    if (foodAlreadyDelivered) {
      this.validationOverlay.set({
        type: 'warning',
        title: 'La comida ya fue entregada',
        ...this.buildBaseTicketDetails(fallbackTicket),
        ticketType: 'CON COMIDA',
        details: 'Este bono ya retiró la comida anteriormente.'
      });
      return;
    }

    this.validationOverlay.set({
      type: 'error',
      title: 'La entrada no es válida',
      details: 'No existe ningún bono registrado con este código o token.'
    });
  }

  private findFallbackAndHandleError(code?: string, token?: string, err?: any): void {
    if (!code && !token) {
      this.handleError(err);
      return;
    }

    this.apiService.listTickets().subscribe({
      next: (res) => {
        const matched = res.success && res.data
          ? res.data.find(t => (code && t.fourDigitCode === code) || (token && t.publicToken === token))
          : undefined;
        this.handleError(err, matched);
      },
      error: () => {
        this.handleError(err);
      }
    });
  }

  searchByCode(): void {
    const code = this.fourDigitInput.trim();
    if (code.length !== 4) {
      this.triggerHaptic(false);
      this.validationOverlay.set({
        type: 'error',
        title: 'La entrada no es válida',
        details: 'El código debe ser exactamente de 4 dígitos.'
      });
      return;
    }

    this.loading.set(true);
    this.apiService.validateTicket({
      four_digit_code: code,
      validation_type: this.validationType
    }).subscribe({
      next: (res) => {
        this.loading.set(false);
        if (res.success && res.data) {
          this.handleSuccess(res.data);
        } else {
          this.findFallbackAndHandleError(code, undefined, { error: { message: res.message } });
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.findFallbackAndHandleError(code, undefined, err);
      }
    });
  }

  private getDirectPreCheckError(ticket: Ticket): string | null {
    if (ticket.status === 'ANULADO') {
      return 'anulado';
    }
    if (this.validationType === 'ENTRADA') {
      return ticket.status === 'USADO_ENTRADA' || ticket.status === 'USADO_COMIDA'
        ? 'ya ingresado'
        : null;
    }
    if (ticket.ticketType === 'SIMPLE') {
      return 'simple';
    }
    if (ticket.status === 'VENDIDO') {
      return 'debe validar ingreso';
    }
    if (ticket.status === 'USADO_COMIDA') {
      return 'la comida ya fue entregada';
    }
    return null;
  }

  validateDirect(ticket: Ticket): void {
    const preCheckError = this.getDirectPreCheckError(ticket);
    if (preCheckError) {
      this.handleError({ error: { message: preCheckError } }, ticket);
      return;
    }

    this.validating.set(true);
    this.apiService.validateTicket({
      four_digit_code: ticket.fourDigitCode,
      public_token: ticket.publicToken,
      validation_type: this.validationType
    }).subscribe({
      next: (res) => {
        this.validating.set(false);
        if (res.success && res.data) {
          this.handleSuccess(res.data);
        } else {
          this.handleError({ error: { message: res.message } }, ticket);
        }
      },
      error: (err) => {
        this.validating.set(false);
        this.handleError(err, ticket);
      }
    });
  }

  loadAllTickets(): void {
    this.apiService.listTickets().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.allTickets.set(res.data);
          this.onSearchFilterChange();
        }
      }
    });
  }

  onSearchFilterChange(): void {
    this.isSearching.set(true);
    const seller = this.sellerNameSearch.trim().toLowerCase();
    const buyer = this.buyerNameSearch.trim().toLowerCase();

    if (!seller && !buyer) {
      this.filteredTickets.set([]);
      this.isSearching.set(false);
      return;
    }

    const filtered = this.allTickets().filter(t => {
      const matchSeller = !seller || t.sellerName?.toLowerCase().includes(seller);
      const matchBuyer = !buyer || t.buyerName?.toLowerCase().includes(buyer);
      return matchSeller && matchBuyer;
    });

    this.filteredTickets.set(filtered);
  }

  selectTicket(t: Ticket): void {
    this.selectedTicket.set(t);
  }

  startCamera(): void {
    this.cameraError.set(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      this.cameraError.set('Tu navegador no soporta el acceso a la cámara.');
      return;
    }

    const constraints: MediaStreamConstraints = {
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      }
    };

    navigator.mediaDevices.getUserMedia(constraints)
      .then((stream) => {
        this.mediaStream = stream;
        this.cameraActive.set(true);
        if (this.videoElement) {
          const video = this.videoElement.nativeElement;
          video.srcObject = stream;
          video.setAttribute('playsinline', 'true');
          video.play().then(() => {
            this.startQrScanningLoop();
          }).catch(e => console.warn('Video play error:', e));
        }
      })
      .catch((err) => {
        this.cameraActive.set(false);
        this.cameraError.set('No se pudo acceder a la cámara. Revisa los permisos.');
        console.error('Camera access error:', err);
      });
  }

  private startQrScanningLoop(): void {
    let lastScanTime = 0;
    const SCAN_INTERVAL_MS = 90;
    const nativeDetector = this.initNativeDetector();

    const scanTick = async () => {
      if (!this.cameraActive() || !this.videoElement?.nativeElement) {
        return;
      }

      const video = this.videoElement.nativeElement;
      const now = performance.now();

      if (video.readyState === video.HAVE_ENOUGH_DATA && (now - lastScanTime >= SCAN_INTERVAL_MS)) {
        lastScanTime = now;

        const detected = (await this.detectWithNativeApi(nativeDetector, video)) || this.detectWithJsQr(video);
        if (detected) {
          this.handleScannedCode(detected);
          return;
        }
      }

      if (this.cameraActive()) {
        this.scanAnimFrameId = requestAnimationFrame(scanTick);
      }
    };

    this.scanAnimFrameId = requestAnimationFrame(scanTick);
  }

  private initNativeDetector(): any {
    if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
      try {
        return new (window as any).BarcodeDetector({ formats: ['qr_code'] });
      } catch {
        return null;
      }
    }
    return null;
  }

  private async detectWithNativeApi(nativeDetector: any, video: HTMLVideoElement): Promise<string | null> {
    if (!nativeDetector) return null;
    try {
      const barcodes = await nativeDetector.detect(video);
      if (barcodes.length > 0 && barcodes[0]?.rawValue) {
        return barcodes[0].rawValue.trim();
      }
    } catch {
      // Fallback to jsQR
    }
    return null;
  }

  private detectWithJsQr(video: HTMLVideoElement): string | null {
    if (!this.scanContext) return null;
    const MAX_WIDTH = 640;
    const scale = Math.min(1, MAX_WIDTH / (video.videoWidth || 640));
    const canvasWidth = Math.floor((video.videoWidth || 640) * scale);
    const canvasHeight = Math.floor((video.videoHeight || 480) * scale);

    if (this.scanCanvas.width !== canvasWidth || this.scanCanvas.height !== canvasHeight) {
      this.scanCanvas.width = canvasWidth;
      this.scanCanvas.height = canvasHeight;
    }

    this.scanContext.drawImage(video, 0, 0, canvasWidth, canvasHeight);
    const imageData = this.scanContext.getImageData(0, 0, canvasWidth, canvasHeight);
    const code = jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: 'attemptBoth'
    });

    return code?.data ? code.data.trim() : null;
  }

  private handleScannedCode(rawText: string): void {
    this.stopCamera();
    let token = rawText;
    let fourDigitCode = '';

    if (rawText.includes('/')) {
      const parts = rawText.split('/');
      token = parts.at(-1) || rawText;
    }

    if (token.length === 4 && /^\d{4}$/.test(token)) {
      fourDigitCode = token;
      token = '';
    }

    this.loading.set(true);
    this.apiService.validateTicket({
      four_digit_code: fourDigitCode || undefined,
      public_token: token || undefined,
      validation_type: this.validationType
    }).subscribe({
      next: (res) => {
        this.loading.set(false);
        if (res.success && res.data) {
          this.handleSuccess(res.data);
        } else {
          this.findFallbackAndHandleError(fourDigitCode, token, { error: { message: res.message } });
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.findFallbackAndHandleError(fourDigitCode, token, err);
      }
    });
  }

  stopCamera(): void {
    if (this.scanAnimFrameId !== null) {
      cancelAnimationFrame(this.scanAnimFrameId);
      this.scanAnimFrameId = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => track.stop());
      this.mediaStream = null;
    }
    this.cameraActive.set(false);
  }

  getStatusBadgeClass(status: string): string {
    switch (status) {
      case 'VENDIDO': return 'neu-badge-vendido';
      case 'USADO_ENTRADA':
      case 'USADO_COMIDA': return 'neu-badge-usado';
      case 'ANULADO': return 'neu-badge-anulado';
      default: return '';
    }
  }

  formatStatus(status?: string): string {
    return status ? status.replaceAll('_', ' ') : '';
  }

  formatType(type?: string): string {
    return type ? type.replaceAll('_', ' ') : '';
  }

  ngOnDestroy(): void {
    this.stopCamera();
  }
}
