/*
* The MIT License (MIT)
*
* Copyright (c) Aspose Pty Ltd
*
* Permission is hereby granted, free of charge, to any person obtaining a copy
* of this software and associated documentation files (the "Software"), to deal
* in the Software without restriction, including without limitation the rights
* to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
* copies of the Software, and to permit persons to whom the Software is
* furnished to do so, subject to the following conditions:
*
* The above copyright notice and this permission notice shall be included in all
* copies or substantial portions of the Software.
*
* THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
* IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
* FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
* AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
* LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
* OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
* SOFTWARE.
*/

import { expect } from "chai";
import "mocha";
import * as TestContext from "../test_context";
import { TestFile } from "../test_file";
import { Serializer } from "../../src/serializer";
import {
    CadLoadOptions,
    ConvertDocumentDirectRequest,
    ConvertDocumentRequest,
    ConvertOptions,
    ConvertSettings,
    DocLangConvertOptions,
    DocLangLoadOptions,
    DownloadFileRequest,
    EmailLoadOptions,
    FinanceLoadOptions,
    LoadOptions,
    MarkdownConvertOptions,
    StoredConvertedResult,
    SvgLoadOptions,
    ThreeDLoadOptions,
    WebConvertOptions,
    WordProcessingConvertOptions,
} from "../../src/model";

/**
 * Options added in GroupDocs.Conversion Cloud v26.12
 */
describe("test_new_options_api", function() {
    this.timeout(180000);

    const outputFolder = TestContext.OUT_FOLDER + "/new-options";

    before(async () => {
        await TestContext.uploadTestFiles();
    });

    after(async () => {
        await TestContext.cleanupTempFiles();
    });

    async function convert(filePath: string, format: string, outputPath: string,
                           loadOptions?: LoadOptions, convertOptions?: ConvertOptions): Promise<StoredConvertedResult[]> {
        const settings = new ConvertSettings();
        settings.filePath = filePath;
        settings.format = format;
        settings.outputPath = outputPath;
        settings.loadOptions = loadOptions;
        settings.convertOptions = convertOptions;

        const result = await TestContext.getConvertApi().convertDocument(new ConvertDocumentRequest(settings));

        expect(result, `${filePath} -> ${format}`).to.be.an("array").that.is.not.empty;
        return result;
    }

    /**
     * Invalid options are answered with HTTP 400 and the "errorInvalidInputData" error code;
     * the SDK rejects with the error code from the response body when there is one.
     */
    async function expectBadRequest(filePath: string, format: string, outputPath: string,
                                    loadOptions?: LoadOptions, convertOptions?: ConvertOptions) {
        let error: any;
        try {
            await convert(filePath, format, outputPath, loadOptions, convertOptions);
        } catch (e) {
            error = e;
        }
        expect(error, "Expected the request to be rejected").to.not.equal(undefined);
        expect(error.code, JSON.stringify(error)).to.be.oneOf(["errorInvalidInputData", 400]);
        expect(error.message, JSON.stringify(error)).to.be.a("string").that.is.not.empty;
    }

    async function downloadText(path: string): Promise<string> {
        const buffer = await TestContext.getFileApi().downloadFile(new DownloadFileRequest(path));
        return buffer.toString("utf8");
    }

    describe("doclang", () => {

        for (const format of ["dclg", "dclx"]) {
            it(`converts to ${format}`, async () => {
                const convertOptions = new DocLangConvertOptions();
                convertOptions.includeLocations = true;

                const result = await convert(TestFile.OnePageDocx.GetPath(), format,
                    `${outputFolder}/${format}`, undefined, convertOptions);

                expect(result[0].name).to.equal(`one-page.${format}`);
                expect(result[0].size).to.be.greaterThan(0);
            });
        }

        for (const [docLang, format] of [["dclg", "pdf"], ["dclg", "md"], ["dclx", "docx"]]) {
            it(`converts from ${docLang} to ${format}`, async () => {
                const docLangResult = await convert(TestFile.OnePageDocx.GetPath(), docLang,
                    `${outputFolder}/${docLang}`);

                const back = await convert(docLangResult[0].path, format,
                    `${outputFolder}/${docLang}-${format}`, new DocLangLoadOptions());

                expect(back[0].size).to.be.greaterThan(0);
                expect(back[0].name.endsWith(`.${format}`), back[0].name).to.equal(true);
            });
        }

        it("adds page images to the dclx archive", async () => {
            const plain = await convert(TestFile.OnePageDocx.GetPath(), "dclx", `${outputFolder}/dclx-plain`);

            const convertOptions = new DocLangConvertOptions();
            convertOptions.includePageImages = true;
            const withImages = await convert(TestFile.OnePageDocx.GetPath(), "dclx",
                `${outputFolder}/dclx-images`, undefined, convertOptions);

            expect(withImages[0].size).to.be.greaterThan(plain[0].size);
        });

        it("rejects page images for dclg", async () => {
            const convertOptions = new DocLangConvertOptions();
            convertOptions.includePageImages = true;

            await expectBadRequest(TestFile.OnePageDocx.GetPath(), "dclg",
                `${outputFolder}/dclg-invalid`, undefined, convertOptions);
        });
    });

    describe("markdown", () => {

        it("stores images as separate files", async () => {
            const convertOptions = new WordProcessingConvertOptions();
            convertOptions.markdownOptions = new MarkdownConvertOptions({ exportImagesAsBase64: false });

            const result = await convert(TestFile.OnePageDocx.GetPath(), "md",
                `${outputFolder}/md-images`, undefined, convertOptions);

            expect(result[0].name).to.equal("one-page.md");
            expect(result.length, "No image files returned").to.be.greaterThan(1);

            const markdown = await downloadText(result[0].path);
            expect(markdown).to.not.contain("data:image");
            for (const image of result.slice(1)) {
                expect(image.name).to.match(/^one-page-image\d+\.\w+$/);
                expect(markdown).to.contain(image.name);
            }
        });

        it("embeds images as base64", async () => {
            const convertOptions = new WordProcessingConvertOptions();
            convertOptions.markdownOptions = new MarkdownConvertOptions({ exportImagesAsBase64: true });

            const result = await convert(TestFile.OnePageDocx.GetPath(), "md",
                `${outputFolder}/md-base64`, undefined, convertOptions);

            expect(result.length).to.equal(1);
            expect(await downloadText(result[0].path)).to.contain("data:image");
        });
    });

    describe("email", () => {

        it("merges attachments into one pdf", async () => {
            const loadOptions = new EmailLoadOptions();
            loadOptions.mergeAttachments = true;
            loadOptions.pageLayout = EmailLoadOptions.PageLayoutEnum.ScaleToPageWidth;

            const result = await convert(TestFile.EmailWithAttachments.GetPath(), "pdf",
                `${outputFolder}/email-merged`, loadOptions);

            expect(result.length).to.equal(1);
            expect(result[0].name).to.equal("with-attachments.pdf");
        });

        it("rejects merging attachments into docx", async () => {
            const loadOptions = new EmailLoadOptions();
            loadOptions.mergeAttachments = true;

            await expectBadRequest(TestFile.EmailWithAttachments.GetPath(), "docx",
                `${outputFolder}/email-merged-invalid`, loadOptions);
        });
    });

    describe("presentation slideshow", () => {

        it("produces one self-contained page", async () => {
            const convertOptions = new WebConvertOptions();
            convertOptions.slideShow = true;

            const result = await convert(TestFile.PptxWithNotes.GetPath(), "html",
                `${outputFolder}/slideshow`, undefined, convertOptions);

            expect(result.length).to.equal(1);
            expect((await downloadText(result[0].path)).toLowerCase()).to.contain("<script");
        });

        it("rejects slideshow with usePdf", async () => {
            const convertOptions = new WebConvertOptions();
            convertOptions.slideShow = true;
            convertOptions.usePdf = true;

            await expectBadRequest(TestFile.PptxWithNotes.GetPath(), "html",
                `${outputFolder}/slideshow-invalid`, undefined, convertOptions);
        });
    });

    describe("cad", () => {

        async function convertCadScope(scope: CadLoadOptions.LayoutScopeEnum): Promise<StoredConvertedResult> {
            const loadOptions = new CadLoadOptions();
            loadOptions.layoutScope = scope;

            const result = await convert(TestFile.DwgThreeLayouts.GetPath(), "pdf",
                `${outputFolder}/cad-${scope}`, loadOptions);

            expect(result.length).to.equal(1);
            return result[0];
        }

        it("layout scope limits the output", async () => {
            const model = await convertCadScope(CadLoadOptions.LayoutScopeEnum.Model);
            const both = await convertCadScope(CadLoadOptions.LayoutScopeEnum.Both);

            expect(model.size).to.be.lessThan(both.size);
        });
    });

    describe("svg", () => {

        it("applies svg load options", async () => {
            const svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"100\" height=\"50\">"
                + "<rect width=\"100\" height=\"50\" fill=\"red\"/></svg>";

            const loadOptions = new SvgLoadOptions();
            loadOptions.format = "svg";
            loadOptions.minimumWidth = 1600;
            loadOptions.minimumHeight = 800;
            loadOptions.skipExternalResources = true;

            const png = await TestContext.getConvertApi().convertDocumentDirect(
                new ConvertDocumentDirectRequest("png", Buffer.from(svg, "utf8"), undefined, undefined, loadOptions));

            expect(png.toString("ascii", 1, 4)).to.equal("PNG");
            // IHDR starts at byte 16: width is a big-endian 32-bit integer.
            const width = png.readUInt32BE(16);
            expect(width, `PNG width is ${width}`).to.be.at.least(1600);
        });
    });

    describe("serialization", () => {

        it("serializes the new properties", () => {
            const settings = new ConvertSettings();
            settings.filePath = "a.dwg";
            settings.format = "html";
            settings.loadOptions = new CadLoadOptions({ layoutScope: CadLoadOptions.LayoutScopeEnum.Layouts });
            settings.convertOptions = new WebConvertOptions({ slideShow: true });
            const settingsJson = Serializer.serialize(settings, "ConvertSettings");
            expect(settingsJson.loadOptions.layoutScope).to.equal("Layouts");
            expect(settingsJson.convertOptions.slideShow).to.equal(true);

            expect(Serializer.serialize(new FinanceLoadOptions({ skipExternalResources: false }), "FinanceLoadOptions"))
                .to.deep.include({ skipExternalResources: false });
            expect(Serializer.serialize(new ThreeDLoadOptions({ skipExternalResources: false }), "ThreeDLoadOptions"))
                .to.deep.include({ skipExternalResources: false });

            const emailJson = Serializer.serialize(new EmailLoadOptions({
                mergeAttachments: true,
                pageLayout: EmailLoadOptions.PageLayoutEnum.ScaleToPageHeight,
            }), "EmailLoadOptions");
            expect(emailJson).to.deep.include({ mergeAttachments: true, pageLayout: "ScaleToPageHeight" });

            const wordJson = Serializer.serialize(new WordProcessingConvertOptions({
                markdownOptions: new MarkdownConvertOptions({ exportImagesAsBase64: false }),
            }), "WordProcessingConvertOptions");
            expect(wordJson.markdownOptions).to.deep.equal({ exportImagesAsBase64: false });

            const docLangJson = Serializer.serialize(new DocLangConvertOptions({
                includeLocations: false,
                includePageImages: true,
            }), "DocLangConvertOptions");
            expect(docLangJson).to.deep.include({ includeLocations: false, includePageImages: true });

            const svgJson = Serializer.serialize(new SvgLoadOptions({
                minimumWidth: 10,
                cropToContentBounds: true,
            }), "SvgLoadOptions");
            expect(svgJson).to.deep.include({ minimumWidth: 10, cropToContentBounds: true });

            const parsed: EmailLoadOptions = Serializer.deserialize(
                { pageLayout: "ScaleToPageWidth", mergeAttachments: true }, "EmailLoadOptions");
            expect(parsed).to.be.instanceOf(EmailLoadOptions);
            expect(parsed.pageLayout).to.equal(EmailLoadOptions.PageLayoutEnum.ScaleToPageWidth);
            expect(parsed.mergeAttachments).to.equal(true);
        });
    });
});
