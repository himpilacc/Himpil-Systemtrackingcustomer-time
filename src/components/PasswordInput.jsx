import { useState } from 'react';
import './PasswordInput.css';

// A password box with a Show / Hide button. Takes the same props as <input>.
export default function PasswordInput(props) {
  const [show, setShow] = useState(false);
  return (
    <span className="pw">
      <input {...props} type={show ? 'text' : 'password'} autoCapitalize="none" spellCheck={false} />
      <button type="button" className="pw-btn" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? 'Hide' : 'Show'}
      </button>
    </span>
  );
}
