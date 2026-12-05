declare module "mammoth/mammoth.browser.min.js" {
  export interface MammothResult {
    value: string;
    messages: Array<{ type: string; message: string }>;
  }
  export function convertToHtml(input: {
    arrayBuffer: ArrayBuffer;
  }): Promise<MammothResult>;
  const mammoth: {
    convertToHtml: typeof convertToHtml;
  };
  export default mammoth;
}

declare module "pdfjs-dist/legacy/build/pdf.mjs" {
  export interface PdfViewport {
    width: number;
    height: number;
  }
  export interface PdfRenderTask {
    promise: Promise<void>;
    cancel: () => void;
  }
  export interface PdfPageProxy {
    getViewport: (opts: { scale: number }) => PdfViewport;
    render: (opts: {
      canvasContext: CanvasRenderingContext2D;
      viewport: PdfViewport;
    }) => PdfRenderTask;
  }
  export interface PdfDocumentProxy {
    numPages: number;
    getPage: (pageNumber: number) => Promise<PdfPageProxy>;
    destroy: () => Promise<void> | void;
  }
  export const GlobalWorkerOptions: { workerSrc: string };
  export function getDocument(src: { data: Uint8Array }): {
    promise: Promise<PdfDocumentProxy>;
  };
}

declare module "*?url" {
  const src: string;
  export default src;
}
