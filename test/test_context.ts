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

import * as fs from "fs";
import * as path from "path";

import { Configuration } from "../src/configuration";
import { Serializer } from "../src/serializer";
import { ConvertApi, InfoApi, ObjectExistsRequest, UploadFileRequest, DeleteFolderRequest } from "../src/conversion_api";
import { StorageApi } from "../src/conversion_api";
import { FileApi } from "../src/conversion_api";
import { FolderApi } from "../src/conversion_api";
import { TestFile } from "./test_file";


let convertApi: ConvertApi;
let infoApi: InfoApi;
let storageApi: StorageApi;
let fileApi: FileApi;
let folderApi: FolderApi;
let uploadPromise: Promise<void>;

export const OUT_FOLDER: string = "converted";

/**
 * Returns API base URL: TEST_API_BASE_URL environment variable or test_settings.json value
 */
export function getApiBaseUrl() {
    const settings = require("./test_settings.json");
    return process.env.TEST_API_BASE_URL || settings.ApiBaseUrl;
}

/**
 * Initializes ConvertApi
 */
export function getConvertApi() {
    if (!convertApi) {
        const settings = require("./test_settings.json");

        const config = new Configuration(
            process.env.TEST_APP_SID || settings.AppSid,
            process.env.TEST_APP_KEY || settings.AppKey
        );
        config.apiBaseUrl = getApiBaseUrl();
        //config.debugging = true;
        convertApi = ConvertApi.fromConfig(config);
        infoApi = InfoApi.fromConfig(config);
        storageApi = StorageApi.fromConfig(config);
        fileApi = FileApi.fromConfig(config);
        folderApi = FolderApi.fromConfig(config);
    }

    return convertApi;
}

export function getInfoApi() {
    if (!convertApi) getConvertApi();
    return infoApi;
}

export function getStorageApi() {
    if (!convertApi) getConvertApi();
    return storageApi;
}

export function getFileApi() {
    if (!convertApi) getConvertApi();
    return fileApi;
}

export function getFolderApi() {
    if (!convertApi) getConvertApi();
    return folderApi;
}

/**
 * Uploads test files (once per test run)
 */
export function uploadTestFiles(): Promise<void> {
    if (!uploadPromise) {
        getConvertApi();
        const testFiles = TestFile.GetTestFiles();
        uploadPromise = Promise.all(testFiles.map((file) => {
            return storageApi.objectExists(new ObjectExistsRequest(file.GetPath())).then((response) => {
                if(!response.exists) {
                    console.log("Uploading: " + file.GetPath());
                    let filebuf = getTestFileBuffer(file);
                    return fileApi.uploadFile(new UploadFileRequest(file.GetPath(), filebuf))
                }
            });
        })).then(() => undefined);
        // allow a retry from the next suite if the upload failed
        uploadPromise.catch(() => { uploadPromise = undefined; });
    }
    return uploadPromise;
}

/**
 * Cleanups temp files
 */
export function cleanupTempFiles() {
    const api = getFolderApi();
    
    const tempDirs = [OUT_FOLDER];    

    return Promise.all(tempDirs.map((dir) => {
        return deleteTempDir(api, dir);
    }));
}

/**
 * Retrieves test file 
 */
export function getTestFileBuffer(file: TestFile) {
    const testFilesDir = path.join(__dirname, "test_files");
    const testFilePath = path.join(testFilesDir, file.GetPath());
    return fs.readFileSync(testFilePath);
}

/**
 * Retrieves test file 
 */
export function serializeIntoBuffer(obj) {
    const serialized = Serializer.serialize(obj, obj.constructor.name);
    const json = JSON.stringify(serialized, undefined, 2);
    return new Buffer(json, "utf-8");
}

const deleteTempDir = (api, dir) => {
    return api.deleteFolder(new DeleteFolderRequest(dir, undefined, true));
};