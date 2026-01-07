import JSZip from 'jszip';
import { FileItem, FileStatus, StoryInfo } from '../types';

// Helper for zero-padding sequences
const padSequence = (num: number): string => num.toString().padStart(6, '0');

export const unzipFiles = async (file: File): Promise<FileItem[]> => {
  const zip = new JSZip();
  const loadedZip = await zip.loadAsync(file);
  const files: FileItem[] = [];

  // Sort file paths naturally to ensure correct order
  const filePaths = Object.keys(loadedZip.files).sort((a, b) => 
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
  );

  let sequenceIndex = 1;

  for (const relativePath of filePaths) {
    const zipEntry = loadedZip.files[relativePath];
    if (!zipEntry.dir && zipEntry.name.toLowerCase().endsWith('.txt')) {
      const content = await zipEntry.async('string');
      const originalName = zipEntry.name.split('/').pop() || zipEntry.name;
      
      // Add padded sequence to ensure sorting
      const sequencedName = `[${padSequence(sequenceIndex++)}] ${originalName}`;

      files.push({
        id: crypto.randomUUID(),
        name: sequencedName, 
        content: content,
        translatedContent: null,
        status: FileStatus.IDLE,
        retryCount: 0,
        originalCharCount: content.length,
        remainingRawCharCount: 0,
      });
    }
  }
  return files;
};

// Simple Docx Parser using JSZip (extracts text from word/document.xml)
export const parseDocx = async (file: File): Promise<string> => {
    try {
        const zip = new JSZip();
        const loadedZip = await zip.loadAsync(file);
        const xmlContent = await loadedZip.file("word/document.xml")?.async("string");
        
        if (!xmlContent) throw new Error("Invalid DOCX file (missing document.xml)");

        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlContent, "text/xml");
        
        // Extract paragraphs (<w:p>) and tab/breaks inside
        const paragraphs = xmlDoc.getElementsByTagName("w:p");
        let fullText = "";

        for (let i = 0; i < paragraphs.length; i++) {
            const p = paragraphs[i];
            let pText = "";
            const texts = p.getElementsByTagName("w:t");
            for (let j = 0; j < texts.length; j++) {
                pText += texts[j].textContent;
            }
            if (pText) fullText += pText + "\n";
        }
        
        return fullText.trim();
    } catch (e: any) {
        throw new Error(`Failed to parse DOCX: ${e.message}`);
    }
};

export const splitContentByRegex = (content: string, customRegex?: string): FileItem[] => {
    // UPDATED REGEX EXPLANATION:
    // (?:^|\n) -> Matches start of line
    // 第[0-9零一二三四五六七八九十百千]+[章話節回] -> Matches 第1章, 第一章, 第100節, 第...回 (added '回' for 'Hồi')
    // .*? -> Matches any title content following it (e.g. space + title)
    // Chapter/Chương/Hồi -> Matches standard headers
    // ^\d+[\.．]\s.*? -> Matches "1. Title", "10. Title"
    // (?=\n|$) -> Ensures it matches the full line up to the newline
    
    const defaultRegex = /(?:^|\n)(?:第[0-9零一二三四五六七八九十百千]+[章話節回].*?|Chapter\s+\d+.*?|Chương\s+\d+.*?|Hồi\s+\d+.*?|^\d+[\.．]\s.*?|^\d+話.*?)(?=\n|$)/im;
    
    const regex = customRegex ? new RegExp(customRegex, 'im') : defaultRegex;
    
    // We need to split but keep the delimiter (Heading)
    const lines = content.split('\n');
    const files: FileItem[] = [];
    let currentBuffer: string[] = [];
    let currentTitle = "Phần mở đầu";
    
    for (const line of lines) {
        if (regex.test(line)) {
            // Found a new chapter header
            if (currentBuffer.length > 0) {
                // Save previous chapter
                const rawTitle = currentTitle.replace(/[:/\\?%*|"<>]/g, '').trim().substring(0, 50) || `Chương ${files.length + 1}`;
                files.push({
                    id: crypto.randomUUID(),
                    name: `[${padSequence(files.length + 1)}] ${rawTitle}`,
                    content: currentBuffer.join('\n').trim(),
                    translatedContent: null,
                    status: FileStatus.IDLE,
                    retryCount: 0,
                    originalCharCount: 0, // Will calc later
                    remainingRawCharCount: 0,
                });
            }
            // Start new chapter
            currentTitle = line.trim();
            currentBuffer = [line];
        } else {
            currentBuffer.push(line);
        }
    }
    
    // Push the last chapter
    if (currentBuffer.length > 0) {
         const rawTitle = currentTitle.replace(/[:/\\?%*|"<>]/g, '').trim().substring(0, 50) || `Chương ${files.length + 1}`;
         files.push({
            id: crypto.randomUUID(),
            name: `[${padSequence(files.length + 1)}] ${rawTitle}`,
            content: currentBuffer.join('\n').trim(),
            translatedContent: null,
            status: FileStatus.IDLE,
            retryCount: 0,
            originalCharCount: 0,
            remainingRawCharCount: 0,
        });
    }
    
    // Recalculate char counts
    files.forEach(f => f.originalCharCount = f.content.length);
    
    return files;
};

export const splitContentByLength = (content: string, charLimit: number = 6000): FileItem[] => {
    // 1. CLEANING STEP: Remove old chapter headers to prevent double headers
    const cleanupRegex = /(?:^|\n)(?:第[0-9零一二三四五六七八九十百千]+[章話節回].*|Chapter\s+\d+.*|Chương\s+\d+.*|Hồi\s+\d+.*|^\d+[\.．]\s.*|^\d+話.*)(?=\n|$)/gim;
    
    // Replace with empty string (or simple newline) and collapse multiple newlines
    const cleanedContent = content.replace(cleanupRegex, '\n').replace(/\n{3,}/g, '\n\n').trim();

    const files: FileItem[] = [];
    let currentIndex = 0;
    let chapterCount = 1;
    const totalLen = cleanedContent.length;

    while (currentIndex < totalLen) {
        let endIndex = Math.min(currentIndex + charLimit, totalLen);
        
        // SMART SPLIT LOGIC:
        // Try to find the nearest newline to avoid cutting in the middle of a paragraph.
        if (endIndex < totalLen) {
            // 1. Look ahead for the next newline (within a 2000 char buffer)
            const nextNewline = cleanedContent.indexOf('\n', endIndex);
            
            if (nextNewline !== -1 && (nextNewline - endIndex) < 2000) {
                 // Found a close newline ahead, extend the chunk to include it
                 endIndex = nextNewline + 1; 
            } else {
                 // 2. If no newline ahead soon, look backwards for the last newline
                 const prevNewline = cleanedContent.lastIndexOf('\n', endIndex);
                 if (prevNewline > currentIndex) {
                     // Found a newline behind, shorten the chunk to end there
                     endIndex = prevNewline + 1;
                 }
                 // 3. If no newline found (giant paragraph), we must force split at charLimit
            }
        }

        const chunkText = cleanedContent.substring(currentIndex, endIndex).trim();
        if (chunkText.length > 0) {
             // AUTO-NUMBERING: "Chương [N]"
             // We prepend this title so the AI knows it's a new chapter context
             const rawTitle = `Chương ${chapterCount}`;
             // Added clear separation
             const finalContent = `${rawTitle}\n\n${chunkText}`;
             
             files.push({
                id: crypto.randomUUID(),
                name: `[${padSequence(chapterCount)}] ${rawTitle}`,
                content: finalContent,
                translatedContent: null,
                status: FileStatus.IDLE,
                retryCount: 0,
                originalCharCount: finalContent.length,
                remainingRawCharCount: 0,
            });
            chapterCount++;
        }
        currentIndex = endIndex;
    }
    return files;
};

export const parseEpub = async (file: File): Promise<{ files: FileItem[], info: Partial<StoryInfo>, coverBlob: Blob | null }> => {
  const zip = new JSZip();
  const loadedZip = await zip.loadAsync(file);

  // 1. Locate .opf file via META-INF/container.xml
  const containerXml = await loadedZip.file("META-INF/container.xml")?.async("string");
  if (!containerXml) throw new Error("Invalid EPUB: META-INF/container.xml not found");

  const parser = new DOMParser();
  const containerDoc = parser.parseFromString(containerXml, "text/xml");
  const rootFileNode = containerDoc.getElementsByTagName("rootfile")[0];
  const opfPath = rootFileNode?.getAttribute("full-path");
  if (!opfPath) throw new Error("Invalid EPUB: No rootfile in container.xml");

  // 2. Parse .opf file
  const opfContent = await loadedZip.file(opfPath)?.async("string");
  if (!opfContent) throw new Error(`Invalid EPUB: OPF file (${opfPath}) not found`);

  const opfDoc = parser.parseFromString(opfContent, "text/xml");
  
  // Extract Metadata
  const metadataTitle = opfDoc.getElementsByTagName("dc:title")[0]?.textContent || 
                        opfDoc.getElementsByTagName("title")[0]?.textContent || "";
  const metadataAuthor = opfDoc.getElementsByTagName("dc:creator")[0]?.textContent || 
                         opfDoc.getElementsByTagName("creator")[0]?.textContent || "";

  // Resolve relative paths (OPF might be in a subdirectory like 'OEBPS/')
  const opfDir = opfPath.substring(0, opfPath.lastIndexOf('/'));
  const getFullPath = (href: string) => opfDir ? `${opfDir}/${href}` : href;

  // 3. Get Manifest (Map id -> href)
  const manifestItems = opfDoc.getElementsByTagName("item");
  const manifest: Record<string, string> = {};
  let coverHref: string | null = null;

  // Try to find cover in manifest via properties="cover-image" (EPUB 3) or id search
  for (let i = 0; i < manifestItems.length; i++) {
    const item = manifestItems[i];
    const id = item.getAttribute("id");
    const href = item.getAttribute("href");
    const properties = item.getAttribute("properties");

    if (id && href) {
        manifest[id] = href;
        
        // Check for cover image
        if (properties === "cover-image" || id.includes("cover") && /\.(jpg|jpeg|png)$/i.test(href)) {
             coverHref = href;
        }
    }
  }

  // If cover not found via manifest properties, check <meta name="cover"> (EPUB 2)
  if (!coverHref) {
      const metaCover = opfDoc.querySelector('meta[name="cover"]');
      if (metaCover) {
          const coverId = metaCover.getAttribute("content");
          if (coverId && manifest[coverId]) {
              coverHref = manifest[coverId];
          }
      }
  }

  // Extract Cover Blob
  let coverBlob: Blob | null = null;
  if (coverHref) {
      const fullCoverPath = getFullPath(coverHref);
      const coverFile = loadedZip.file(fullCoverPath);
      if (coverFile) {
          coverBlob = await coverFile.async("blob");
      }
  }

  // 4. Get Spine (Order of chapters)
  const spineItems = opfDoc.getElementsByTagName("itemref");
  
  const files: FileItem[] = [];
  let chapterIndex = 1;

  for (let i = 0; i < spineItems.length; i++) {
    const idref = spineItems[i].getAttribute("idref");
    if (!idref || !manifest[idref]) continue;

    const href = manifest[idref];
    const fullPath = getFullPath(href);
    
    // Read HTML/XHTML content
    const fileContent = await loadedZip.file(fullPath)?.async("string");
    if (!fileContent) continue;

    // Parse HTML and extract text
    const htmlDoc = parser.parseFromString(fileContent, "text/html");
    
    // Clean up script and style tags to avoid noise
    const scripts = htmlDoc.getElementsByTagName('script');
    const styles = htmlDoc.getElementsByTagName('style');
    for (let j = scripts.length - 1; j >= 0; j--) scripts[j].parentNode?.removeChild(scripts[j]);
    for (let j = styles.length - 1; j >= 0; j--) styles[j].parentNode?.removeChild(styles[j]);

    // Extract text. innerText preserves newlines for block elements better than textContent
    let rawText = htmlDoc.body ? htmlDoc.body.innerText : (htmlDoc.documentElement.innerText || "");
    
    // Basic cleanup
    rawText = rawText.trim();

    // Skip empty or too short files (often covers, TOCs, etc.)
    if (rawText.length < 50) continue;

    files.push({
      id: crypto.randomUUID(),
      name: `[${padSequence(chapterIndex)}] Chương ${chapterIndex++}`, // Auto-numbering chapters with sequence
      content: rawText,
      translatedContent: null,
      status: FileStatus.IDLE,
      retryCount: 0,
      originalCharCount: rawText.length,
      remainingRawCharCount: 0,
    });
  }

  return {
    files,
    info: {
        title: metadataTitle,
        author: metadataAuthor
    },
    coverBlob
  };
};

export const createMergedFile = (files: FileItem[]): string => {
  // Sort files naturally by name before merging
  const sortedFiles = [...files].sort((a, b) => 
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  );

  return sortedFiles
    .filter((f) => f.status === FileStatus.COMPLETED && f.translatedContent)
    .map((f) => {
        // Just return the content. We do NOT append f.name (e.g. C1264.TXT) to avoid clutter.
        // The translatedContent normally contains the Chapter Title at the top.
        return f.translatedContent?.trim();
    }) 
    .join('\n\n'); 
};

export const downloadRawAsZip = async (files: FileItem[], filename: string) => {
    const zip = new JSZip();
    
    // Sort files naturally
    const sortedFiles = [...files].sort((a, b) => 
        a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );
    
    // Add each file to ZIP
    sortedFiles.forEach(f => {
        // Sanitize filename
        let safeName = f.name.replace(/[:/\\?%*|"<>]/g, '_').trim();
        if (!safeName.toLowerCase().endsWith('.txt')) {
            safeName += '.txt';
        }
        zip.file(safeName, f.content);
    });
    
    const blob = await zip.generateAsync({ type: "blob" });
    
    // Trigger download
    const element = document.createElement('a');
    const url = URL.createObjectURL(blob);
    element.href = url;
    element.download = filename.endsWith('.zip') ? filename : `${filename}.zip`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    URL.revokeObjectURL(url);
};

export const createMergedRawFile = (files: FileItem[]): string => {
  // Sort files naturally by name before merging
  const sortedFiles = [...files].sort((a, b) => 
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  );

  return sortedFiles
    .map((f) => {
        return f.content.trim();
    }) 
    .join('\n\n'); 
};

export const downloadTextFile = (filename: string, content: string) => {
  const element = document.createElement('a');
  const file = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(file);
  element.href = url;
  element.download = filename;
  document.body.appendChild(element);
  element.click();
  document.body.removeChild(element);
  URL.revokeObjectURL(url);
};

export const downloadJsonFile = (filename: string, data: any) => {
  const element = document.createElement('a');
  const file = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  element.href = url;
  element.download = filename;
  document.body.appendChild(element);
  element.click();
  document.body.removeChild(element);
  URL.revokeObjectURL(url);
};

export const readFileAsText = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target?.result as string);
    reader.onerror = (e) => reject(e);
    reader.readAsText(file);
  });
};

export const downloadEpubFile = (filename: string, blob: Blob) => {
  const element = document.createElement('a');
  const url = URL.createObjectURL(blob);
  element.href = url;
  element.download = filename;
  document.body.appendChild(element);
  element.click();
  document.body.removeChild(element);
  URL.revokeObjectURL(url);
};

// Helper to escape XML characters
const escapeXml = (unsafe: string) => {
  return unsafe.replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case '\'': return '&apos;';
      case '"': return '&quot;';
      default: return c;
    }
  });
};

export const generateEpub = async (
  files: FileItem[], 
  storyInfo: StoryInfo, 
  coverImage: File | null
): Promise<Blob> => {
  const zip = new JSZip();
  const sortedFiles = [...files].sort((a, b) => 
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  ).filter(f => f.status === FileStatus.COMPLETED && f.translatedContent);

  if (sortedFiles.length === 0) throw new Error("No completed files to generate EPUB");

  const title = storyInfo.title || "Unknown Title";
  const author = storyInfo.author || "Unknown Author";
  
  // Safe UUID generation
  const uuid = self.crypto && self.crypto.randomUUID ? self.crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });

  const date = new Date().toISOString().split('T')[0];

  // 1. Mimetype (must be first, uncompressed)
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });

  // 2. Container
  zip.folder("META-INF")?.file("container.xml", `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
    <rootfiles>
        <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
    </rootfiles>
</container>`);

  // 3. OEBPS Folder
  const oebps = zip.folder("OEBPS");
  if (!oebps) throw new Error("Failed to create OEBPS folder");

  // Handle Cover Image
  let coverManifest = "";
  let coverMeta = "";
  if (coverImage) {
      const coverExt = coverImage.name.split('.').pop()?.toLowerCase() || 'jpg';
      const coverMime = coverImage.type || (coverExt === 'png' ? 'image/png' : 'image/jpeg');
      const coverFilename = `Images/cover.${coverExt}`;
      
      oebps.file(coverFilename, coverImage);
      
      coverManifest = `<item id="cover-image" href="${coverFilename}" media-type="${coverMime}"/>`;
      coverMeta = `<meta name="cover" content="cover-image" />`;
  }

  // CSS
  oebps.file("Styles/style.css", `
    body { font-family: "Times New Roman", serif; line-height: 1.5; margin: 1em; }
    h1, h2 { text-align: center; color: #333; page-break-after: avoid; font-weight: bold; }
    p { text-indent: 1.5em; margin: 0.5em 0; text-align: justify; }
    img { max-width: 100%; height: auto; }
  `);

  // Chapters Content
  let manifestItems = "";
  let spineItems = "";
  let navPoints = "";
  let tocLinks = "";

  sortedFiles.forEach((file, index) => {
    const chapterId = `chapter_${index + 1}`;
    const chapterFilename = `Text/${chapterId}.xhtml`;
    const relativeChapterPath = `${chapterId}.xhtml`; // Used for Nav (sibling)
    
    // --- SMART TITLE EXTRACTION & BODY CLEANUP ---
    const lines = (file.translatedContent || "").split('\n').map(l => l.trim()).filter(l => l);
    
    let displayTitle = file.name.replace(/\.(txt|zip)$/i, '');
    let bodyParagraphs = lines;

    let titleIndex = -1;
    const priorityTitleRegex = /^(Chương|Hồi|Quyển|Chapter|Tiết)\s*\d+/i;

    for (let i = 0; i < Math.min(lines.length, 5); i++) {
        if (priorityTitleRegex.test(lines[i]) && lines[i].length < 350) {
            titleIndex = i;
            break;
        }
    }

    if (titleIndex !== -1) {
        displayTitle = lines[titleIndex];
        bodyParagraphs = lines.slice(titleIndex + 1);
    } else if (lines.length > 0) {
        const firstLine = lines[0];
        if (firstLine.length < 80) {
            displayTitle = firstLine;
            bodyParagraphs = lines.slice(1);
        }
    }

    // Generate HTML Body
    const htmlBody = bodyParagraphs.map(line => `<p>${escapeXml(line)}</p>`).join('\n');

    const xhtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head>
  <title>${escapeXml(displayTitle)}</title>
  <link href="../Styles/style.css" rel="stylesheet" type="text/css"/>
</head>
<body>
  <h2>${escapeXml(displayTitle)}</h2>
  ${htmlBody}
</body>
</html>`;

    oebps.file(chapterFilename, xhtml);

    // Metadata entries
    manifestItems += `<item id="${chapterId}" href="${chapterFilename}" media-type="application/xhtml+xml"/>\n`;
    spineItems += `<itemref idref="${chapterId}"/>\n`;
    
    // NCX NavMap (Path relative to OPF root, so Text/...)
    navPoints += `
    <navPoint id="navPoint-${index + 1}" playOrder="${index + 1}">
      <navLabel><text>${escapeXml(displayTitle)}</text></navLabel>
      <content src="${chapterFilename}"/>
    </navPoint>`;

    // EPUB 3 Nav (Path relative to nav.xhtml inside Text/, so just filename)
    tocLinks += `<li><a href="${relativeChapterPath}">${escapeXml(displayTitle)}</a></li>`;
  });

  // Table of Contents (EPUB 3 - nav.xhtml)
  const navXhtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>Mục Lục</title></head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Mục Lục</h1>
    <ol>
      ${tocLinks}
    </ol>
  </nav>
</body>
</html>`;
  oebps.file("Text/nav.xhtml", navXhtml);

  // Content.opf
  const contentOpf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookId" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>${escapeXml(title)}</dc:title>
    <dc:creator>${escapeXml(author)}</dc:creator>
    <dc:language>vi</dc:language>
    <dc:identifier id="BookId">urn:uuid:${uuid}</dc:identifier>
    <dc:date>${date}</dc:date>
    <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta>
    ${coverMeta}
  </metadata>
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="style" href="Styles/style.css" media-type="text/css"/>
    <item id="nav" href="Text/nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    ${coverManifest}
    ${manifestItems}
  </manifest>
  <spine toc="ncx">
    ${spineItems}
  </spine>
</package>`;

  oebps.file("content.opf", contentOpf);

  // TOC.ncx (Backward compatibility)
  const tocNcx = `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="urn:uuid:${uuid}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${escapeXml(title)}</text></docTitle>
  <navMap>
    ${navPoints}
  </navMap>
</ncx>`;

  oebps.file("toc.ncx", tocNcx);

  return await zip.generateAsync({ type: "blob" });
};