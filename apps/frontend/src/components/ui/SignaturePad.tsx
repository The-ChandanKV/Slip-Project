import React, { useRef, useCallback } from 'react';
import SignatureCanvas from 'react-signature-canvas';
import { Eraser } from 'lucide-react';
import { Button } from './Button';

interface SignaturePadProps {
  onChange: (base64: string | null) => void;
  signatureUrl?: string | null;
  disabled?: boolean;
}

export const SignaturePad: React.FC<SignaturePadProps> = ({
  onChange,
  signatureUrl,
  disabled = false,
}) => {
  const sigRef = useRef<SignatureCanvas>(null);
  const [showCanvas, setShowCanvas] = React.useState(!signatureUrl);

  const handleClear = useCallback(() => {
    sigRef.current?.clear();
    onChange(null);
  }, [onChange]);

  const handleEnd = useCallback(() => {
    if (sigRef.current && !sigRef.current.isEmpty()) {
      const base64 = sigRef.current.toDataURL('image/png');
      onChange(base64);
    }
  }, [onChange]);

  if (signatureUrl && !showCanvas) {
    return (
      <div className="space-y-3">
        <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
          <p className="text-xs text-gray-500 mb-2">Existing Signature</p>
          <img
            src={signatureUrl}
            alt="Officer Signature"
            className="max-h-24 object-contain"
          />
        </div>
        {!disabled && (
          <Button
            variant="secondary"
            size="sm"
            type="button"
            onClick={() => setShowCanvas(true)}
          >
            Re-sign
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div
        className={`border-2 border-dashed rounded-lg overflow-hidden ${
          disabled ? 'border-gray-200 bg-gray-100' : 'border-gray-300 bg-white'
        }`}
      >
        {disabled ? (
          <div className="h-32 flex items-center justify-center text-gray-400 text-sm">
            Signature capture disabled
          </div>
        ) : (
          <SignatureCanvas
            ref={sigRef}
            canvasProps={{
              className: 'w-full h-32 touch-none',
              style: { width: '100%', height: '128px' },
            }}
            onEnd={handleEnd}
            penColor="#0D47A1"
          />
        )}
      </div>
      {!disabled && (
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            type="button"
            onClick={handleClear}
          >
            <Eraser className="h-3.5 w-3.5" />
            Clear
          </Button>
          <p className="text-xs text-gray-400">
            Sign above using mouse or touch
          </p>
        </div>
      )}
    </div>
  );
};
