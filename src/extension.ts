import * as vscode from 'vscode';
import * as cp from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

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

        const args = [
            mdPath,
            '-o', docxPath,
            '--reference-doc', refDoc,
            '--from', 'gfm' // GitHub-flavored Markdown, поддерживает таблицы
        ];

        vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'Конвертация в DOCX...',
            cancellable: false
        }, () => {
            return new Promise<void>((resolve, reject) => {
                cp.execFile(pandocPath, args, (error, stdout, stderr) => {
                    if (error) {
                        vscode.window.showErrorMessage(`Pandoc: ${stderr || error.message}`);
                        reject(error);
                    } else {
                        vscode.window.showInformationMessage(`Готово: ${docxPath}`);
                        resolve();
                    }
                });
            });
        });
    });

    context.subscriptions.push(disposable);
}