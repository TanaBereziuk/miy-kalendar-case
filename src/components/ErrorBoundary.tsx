import { Component, type ErrorInfo, type ReactNode } from 'react';

/**
 * Запобіжник (30.11, після огляду коду): якщо під час показу екрана сталася помилка,
 * замість білого екрана — коротке пояснення й кнопка «Перезавантажити».
 * Дані не губляться: події, страви й налаштування лежать у базі або в черзі на цьому пристрої.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[мій календар] помилка екрана', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="crash" role="alert">
        <div className="crash-card">
          <h1 className="head-font crash-title">сторінку не вдалося показати</h1>
          <p className="crash-text">
            Ваші події й налаштування збережено — у базі або на цьому пристрої, якщо немає інтернету. Перезавантажте сторінку.
          </p>
          <button type="button" className="crash-btn" onClick={() => window.location.reload()}>
            Перезавантажити
          </button>
        </div>
      </div>
    );
  }
}
