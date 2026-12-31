// Blok düzenleyicide beklenmeyen hata olursa sayfa kapanmaz: yazı taslakta durur, metin düzenleyici açılır.
import React from "react";

export default class BlockGuard extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch() { this.props.onFail?.(); }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="bk-failed" role="alert">
        <p>Düzenleyicide bir sorun oldu. Yazdıklarınız duruyor.</p>
        <button type="button" onClick={() => this.setState({ failed: false })}>Yeniden dene</button>
        <button type="button" onClick={this.props.onText}>Metin olarak düzenle</button>
      </div>
    );
  }
}
