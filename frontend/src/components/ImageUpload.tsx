import { useCallback, useMemo } from 'react';
import { useDropzone } from 'react-dropzone';
import { ImagePlus, X } from 'lucide-react';
import { useMosaic } from '../hooks/useMosaic';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_FORMATS = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
};

const SAMPLE_EXAMPLES = [
  { raw: '/samples/raw_1.jpg', mosaic: '/samples/mosaic_1.png', name: 'Example 1' },
  { raw: '/samples/raw_2.jpeg', mosaic: '/samples/mosaic_2.png', name: 'Example 2' },
];

export function ImageUpload() {
  const { uploadedFile, setUploadedFile, clearMosaic, mosaicData } = useMosaic();
  const previewUrl = useMemo(
    () => (uploadedFile ? URL.createObjectURL(uploadedFile) : null),
    [uploadedFile]
  );

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      if (acceptedFiles.length > 0) setUploadedFile(acceptedFiles[0]);
    },
    [setUploadedFile]
  );

  const { getRootProps, getInputProps, isDragActive, fileRejections } = useDropzone({
    onDrop,
    accept: ACCEPTED_FORMATS,
    maxSize: MAX_FILE_SIZE,
    maxFiles: 1,
    multiple: false,
  });

  const loadExample = async (src: string, name: string) => {
    const blob = await fetch(src).then((r) => r.blob());
    const extension = src.split('.').pop();
    setUploadedFile(new File([blob], `${name.toLowerCase().replace(/\s+/g, '-')}.${extension}`, { type: blob.type }));
  };

  const handleClear = () => {
    setUploadedFile(null);
    clearMosaic();
  };

  const hasErrors = fileRejections.length > 0;
  const errorMessage = hasErrors
    ? fileRejections[0].errors[0].code === 'file-too-large'
      ? 'File is too large. Maximum size is 10 MB.'
      : fileRejections[0].errors[0].code === 'file-invalid-type'
      ? 'Invalid file type. Please upload a JPEG, PNG, or WebP image.'
      : 'File upload error. Please try again.'
    : null;

  if (uploadedFile) {
    return (
      <div className="flex items-center gap-4">
        {previewUrl && (
          <img src={previewUrl} alt="Your photo" className="flex-shrink-0 w-16 h-16 object-cover rounded-control" />
        )}
        <div className="flex-1 min-w-0">
          <p className="text-callout font-medium text-text-primary truncate" title={uploadedFile.name}>
            {uploadedFile.name}
          </p>
          <p className="text-caption text-text-muted">
            {(uploadedFile.size / 1024 / 1024).toFixed(2)} MB
          </p>
        </div>
        {/* With a mosaic on screen, "Start over" does this and asks first */}
        {!mosaicData && (
          <button onClick={handleClear} className="btn-icon flex-shrink-0 !bg-transparent" aria-label="Remove photo">
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div
        {...getRootProps()}
        className={`upload-zone${isDragActive ? ' drag-active' : ''}${hasErrors ? ' has-error' : ''}`}
      >
        <input {...getInputProps()} />
        <ImagePlus className="w-8 h-8 mx-auto mb-3 text-accent" strokeWidth={1.5} aria-hidden />
        <p className="text-headline font-semibold text-text-primary">
          {isDragActive ? 'Drop it here' : (
            <>
              <span className="[@media(pointer:coarse)]:hidden">Drop a photo, or click to browse</span>
              <span className="hidden [@media(pointer:coarse)]:inline">Choose a photo</span>
            </>
          )}
        </p>
        <p className="text-caption text-text-muted mt-1">JPG, PNG or WebP, up to 10 MB</p>
        {hasErrors && <p role="alert" className="text-error-light text-callout mt-3">{errorMessage}</p>}
      </div>

      {/* Examples: one click loads the photo so people can try the app without their own */}
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-callout text-text-secondary">No photo handy? Try an example</span>
        {SAMPLE_EXAMPLES.map((example) => (
          <button
            key={example.name}
            type="button"
            onClick={() => loadExample(example.raw, example.name)}
            className="pressable rounded-control hover:opacity-85"
            title={`Use ${example.name}`}
          >
            <img src={example.raw} alt={`Use ${example.name}`} className="w-11 h-11 object-cover block rounded-control" />
          </button>
        ))}
      </div>
    </div>
  );
}
