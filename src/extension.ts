import * as vscode from 'vscode';
import * as cp from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import AdmZip from 'adm-zip';

export function activate(context: vscode.ExtensionContext) {
    let disposable = vscode.commands.registerCommand('gostMd2Docx.convert', async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor || editor.document.languageId !== 'markdown') {
            vscode.window.showErrorMessage('Откройте Markdown-файл для конвертации.');
            return;
        }

        const mdPath = editor.document.uri.fsPath;
        const docxPath = mdPath.replace(/\.md$/i, '.docx');
        const config = vscode.workspace.getConfiguration('gostMd2Docx');
        const pandocPath = config.get<string>('pandocPath', 'pandoc');

        // Путь к шаблону: из настроек или встроенный в расширение
        let refDoc = config.get<string>('referenceDoc', '');
        if (!refDoc) {
            refDoc = path.join(context.extensionPath, 'templates', 'gost-reference.docx');
        }

        if (!fs.existsSync(refDoc)) {
            vscode.window.showErrorMessage(`Шаблон стилей не найден: ${refDoc}`);
            return;
        }

        // Читаем путь к pandoc-crossref из настроек VS Code
        // Если пользователь не менял настройки, по умолчанию будет 'pandoc-crossref'
        const crossrefPath = config.get<string>('crossrefPath', 'pandoc-crossref');
        const crossrefConfigPath = path.join(context.extensionPath, 'crossref-config.yaml');
        
        // Получаем файл для настройки ширин таблиц 'table-widths.lua'
        const tableFilterPath = path.join(context.extensionPath, 'filters', 'table-widths.lua');

        // Получаем файл для настройки ширины картинок по умолчанию 'table-widths.lua'
        const imageFilterPath = path.join(context.extensionPath, 'filters', 'image-settings.lua');

        // Получаем файл для настройки отступа параграфа, следующего за таблицей 'table-spacing.lua'
        const tableSpacingFilterPath = path.join(context.extensionPath, 'filters', 'table-spacing.lua');

        // Получаем директорию, в которой находится текущий .md файл
        const mdDir = path.dirname(mdPath);
        
        const args = [
            mdPath,
            '-o', docxPath,
            '--reference-doc', refDoc,
            '--from', 'markdown',
            '--filter', crossrefPath,               // <-- Теперь используется переменная из настроек
            '--lua-filter', tableFilterPath,
            '--lua-filter', imageFilterPath,
            '--lua-filter', tableSpacingFilterPath,
            '--metadata-file', crossrefConfigPath,
            '--resource-path', mdDir
        ];

        vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'Конвертация в DOCX...',
            cancellable: false
        }, () => {
            return new Promise<void>((resolve, reject) => {
                cp.execFile(pandocPath, args, async (error, stdout, stderr) => {
                    if (error) {
                        vscode.window.showErrorMessage(`Pandoc: ${stderr || error.message}`);
                        reject(error);
                    } else {
                        try {
                            await postProcessDocx(docxPath);
                            vscode.window.showInformationMessage(`Готово (с постобработкой): ${docxPath}`);
                            resolve();
                        } catch (postError) {
                            vscode.window.showWarningMessage(`Файл создан, но постобработка не удалась: ${postError}`);
                            resolve();
                        }
                    }
                });
            });
        });
    });

    context.subscriptions.push(disposable);
}

/**
 * Постобработка DOCX: 
 * Улучшает верстку сгенерированных таблиц.
 */
async function postProcessDocx(docxPath: string): Promise<void> {
    try {
        const zip = new AdmZip(docxPath);
        let documentXml = zip.readAsText('word/document.xml');

        // 1. Удаляем любые теги повторения шапки, которые мог сгенерировать Pandoc
        documentXml = documentXml.replace(/<w:tblHeader[^>]*\/>/g, '');

        // 2. Разбиваем XML по таблицам для точечной обработки
        const parts = documentXml.split('<w:tbl>');
        let newXml = parts[0];

        for (let i = 1; i < parts.length; i++) {
            let tableContent = parts[i];

            // Находим первую строку таблицы и запрещаем её разрыв
            // (чтобы шапка всегда оставалась с первыми данными)
            const firstTrEnd = tableContent.indexOf('</w:tr>');
            if (firstTrEnd !== -1) {
                let firstTr = tableContent.substring(0, firstTrEnd + 7);
                
                // Если тег <w:trPr> уже есть, добавляем cantSplit внутрь, иначе создаем
                if (firstTr.includes('<w:trPr>')) {
                    firstTr = firstTr.replace('<w:trPr>', '<w:trPr><w:cantSplit/>');
                } else if (firstTr.includes('<w:trPr/>')) {
                    firstTr = firstTr.replace('<w:trPr/>', '<w:trPr><w:cantSplit/></w:trPr>');
                } else {
                    firstTr = firstTr.replace('<w:tr>', '<w:tr><w:trPr><w:cantSplit/></w:trPr>');
                }
                tableContent = firstTr + tableContent.substring(firstTrEnd + 7);
            }

            // Находим абзац перед таблицей (заголовок или подпись) и привязываем его к таблице
            const lastPIndex = newXml.lastIndexOf('</w:p>');
            if (lastPIndex !== -1) {
                const pPrEndIndex = newXml.lastIndexOf('</w:pPr>', lastPIndex);
                if (pPrEndIndex !== -1) {
                    newXml = newXml.slice(0, pPrEndIndex) + '<w:keepNext/>' + newXml.slice(pPrEndIndex);
                }
            }
            newXml += '<w:tbl>' + tableContent;
        }
        documentXml = newXml;

        // Записываем обратно
        zip.updateFile('word/document.xml', Buffer.from(documentXml, 'utf-8'));
        zip.writeZip(docxPath);
        
        console.log('Постобработка DOCX завершена (чистовая версия).');
    } catch (error) {
        console.error('Ошибка при постобработке DOCX:', error);
        throw error;
    }
}