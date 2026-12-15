import {access} from 'node:fs/promises';
import path from 'node:path';
import {desktopDirectory} from './desktop-downloads.mjs';

export const PHOTO_FOLDER_NAME='상품등록기사진폴더';
export const GDRIVE_APP_FOLDER_NAME='지오다노_상품등록기';

const DRIVE_ROOT_NAMES=['내 드라이브','My Drive'];
const DRIVE_SCAN_TTL_MS=30000;
let cachedDriveScan=null,cachedDriveScanAt=0;

async function pathExists(target){
 try{await access(target);return true;}catch{return false;}
}

function defaultWindowsDriveLetters(){
 // Check G: first (Google Drive default), then D: through Z: excluding G:.
 const letters=['G'];
 for(let code=68;code<=90;code++){
  const letter=String.fromCharCode(code);
  if(letter!=='G')letters.push(letter);
 }
 return letters;
}

async function detectWindowsGoogleDriveRoots(){
 if(process.platform!=='win32')return [];
 // Fast path: G: drive is the default Google Drive mount on Windows.
 const fastCandidates=DRIVE_ROOT_NAMES.map(name=>`G:\\${name}`);
 const fastHits=[];
 for(const dir of fastCandidates){
  if(await pathExists(dir))fastHits.push(dir);
 }
 if(fastHits.length)return fastHits;

 // Fallback scan D:..Z: for PCs where Google Drive is mounted on another drive letter.
 const others=defaultWindowsDriveLetters().slice(1);
 const checks=[];
 for(const letter of others){
  for(const name of DRIVE_ROOT_NAMES){
   const dir=`${letter}:\\${name}`;
   checks.push(pathExists(dir).then(ok=>ok?dir:null));
  }
 }
 const results=await Promise.all(checks);
 return results.filter(Boolean);
}

async function resolveGoogleDriveRoots(driveRoots){
 if(Array.isArray(driveRoots))return driveRoots.filter(Boolean);
 if(!cachedDriveScan||Date.now()-cachedDriveScanAt>=DRIVE_SCAN_TTL_MS){
  cachedDriveScanAt=Date.now();
  cachedDriveScan=detectWindowsGoogleDriveRoots().catch(()=>{cachedDriveScan=null;return [];});
 }
 return cachedDriveScan;
}

export function clearPhotoRootCache(){
 cachedDriveScan=null;
 cachedDriveScanAt=0;
}

export async function resolvePhotoParents({desktop,driveRoots,envDir}={}){
 if(desktop)return [path.join(desktop,PHOTO_FOLDER_NAME)];
 const explicit=String(envDir??process.env.PHOTO_ROOT_DIR??'').trim();
 if(explicit)return [path.resolve(explicit)];

 const parents=[];
 const addUnique=dir=>{
  const resolved=path.resolve(dir);
  if(!parents.some(existing=>existing.toLowerCase()===resolved.toLowerCase()))parents.push(resolved);
 };

 const gdriveRoots=await resolveGoogleDriveRoots(driveRoots);
 for(const root of gdriveRoots){
  const nested=path.join(root,GDRIVE_APP_FOLDER_NAME,PHOTO_FOLDER_NAME);
  if(await pathExists(nested))addUnique(nested);
 }
 for(const root of gdriveRoots){
  const topLevel=path.join(root,PHOTO_FOLDER_NAME);
  if(await pathExists(topLevel))addUnique(topLevel);
 }

 try{
  const desk=await desktopDirectory();
  if(desk)addUnique(path.join(desk,PHOTO_FOLDER_NAME));
 }catch{
  // If desktop lookup fails while Google Drive is already available, keep going.
  if(!parents.length)throw Error('사진 폴더 기준 경로(Google Drive 또는 바탕화면)를 확인하지 못했습니다.');
 }
 return parents;
}

export async function resolvePrimaryPhotoParent({desktop,driveRoots,envDir}={}){
 if(desktop)return path.join(desktop,PHOTO_FOLDER_NAME);
 const explicit=String(envDir??process.env.PHOTO_ROOT_DIR??'').trim();
 if(explicit)return path.resolve(explicit);

 const gdriveRoots=await resolveGoogleDriveRoots(driveRoots);
 for(const root of gdriveRoots){
  const nested=path.join(root,GDRIVE_APP_FOLDER_NAME,PHOTO_FOLDER_NAME);
  if(await pathExists(nested))return path.resolve(nested);
 }
 for(const root of gdriveRoots){
  const appDir=path.join(root,GDRIVE_APP_FOLDER_NAME);
  if(await pathExists(appDir))return path.resolve(path.join(appDir,PHOTO_FOLDER_NAME));
 }
 for(const root of gdriveRoots){
  const topLevel=path.join(root,PHOTO_FOLDER_NAME);
  if(await pathExists(topLevel))return path.resolve(topLevel);
 }

 return path.join(await desktopDirectory(),PHOTO_FOLDER_NAME);
}
