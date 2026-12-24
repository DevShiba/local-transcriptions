; The installer's own wording and layout. Tauri includes this file before it declares the pages,
; which is when Modern UI reads these.
!define MUI_HEADERIMAGE_RIGHT

!define MUI_WELCOMEPAGE_TITLE "Local Transcription"
!define MUI_WELCOMEPAGE_TEXT "Writes down audio, video and YouTube links on this computer. Your recordings are not sent to a cloud service.$\r$\n$\r$\nThe speech model and tools come with it: about 1.8 GB, with nothing else to download.$\r$\n$\r$\nFor summaries and translations, install Ollama separately.$\r$\n$\r$\nSelect Next to continue."

!define MUI_FINISHPAGE_TITLE "Ready to use"
!define MUI_FINISHPAGE_TEXT "Local Transcription is installed.$\r$\n$\r$\nDrop a recording on its window, or paste a link, to have it written down."
