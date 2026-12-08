import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kendala saat memuat tampilan AVE STORE.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('AVE STORE ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F8FC] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#DDDCEB] p-8">
            <div className="flex items-center gap-3 text-[#B91C1C] mb-4">
              <AlertTriangle className="w-6 h-6 shrink-0" aria-hidden="true" />
              <h1 className="font-display text-xl font-bold text-[#0F172A]">
                Terjadi Gangguan Sementara
              </h1>
            </div>
            <p className="text-sm text-[#475569] leading-relaxed mb-6">
              Sistem mendeteksi kendala pada sesi saat ini. Silakan muat ulang halaman untuk kembali menggunakan layanan AVE STORE.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#5B21B6] text-white text-sm font-semibold hover:bg-[#4C1D95] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
