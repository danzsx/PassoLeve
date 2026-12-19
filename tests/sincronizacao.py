"""Dois clientes em perfis isolados, com o protocolo de dados simulado em memória."""
import base64
import json
import mimetypes
import time
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

root = Path(".verificacao/cloud").resolve()
assert (root/"index.html").exists(), "Gere o build de teste"
records = {}
owner = '00000000-0000-4000-8000-000000000011'
errors = []
offline = set()
def part(obj):
    return base64.urlsafe_b64encode(json.dumps(obj).encode()).decode().rstrip("=")
expires = int(time.time())+3600
token = part({"alg":"HS256","typ":"JWT"})+"."+part({"sub":owner,"exp":expires,"role":"authenticated"})+".test"
user = {"id":owner,"email":"estudo@example.invalid","role":"authenticated","app_metadata":{},"user_metadata":{}}
def handle(route):
    req = route.request
    u = urlsplit(req.url)
    if u.netloc=="estudo.invalid":
        file=(root/(u.path.lstrip("/") or "index.html")).resolve()
        if file.is_relative_to(root) and file.is_file():
            mime = "application/javascript" if file.suffix in [".js",".mjs"] else mimetypes.guess_type(file)[0]
            return route.fulfill(path=file,content_type=mime or "application/octet-stream")
        return route.fulfill(status=404)
    if u.netloc!="sync.invalid" or req.frame.page in offline:
        return route.abort()
    headers={"Access-Control-Allow-Origin":"https://estudo.invalid","Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"*"}
    def reply(obj):
        return route.fulfill(headers=headers,json=obj)
    if req.method=="OPTIONS":
        return reply({})
    if u.path=="/auth/v1/token":
        return reply({"user":user,"access_token":token,"refresh_token":"temporary","expires_in":3600,"expires_at":expires,"token_type":"bearer"})
    if u.path=="/auth/v1/user":
        return reply(user)
    if req.headers.get('authorization')!="Bearer "+token:
        errors.append("auth")
        return route.fulfill(status=403)
    if u.path=="/rest/v1/rpc/pl_merge":
        body=req.post_data_json
        assert body["expected_owner"]==owner
        for row in body["batch"]:
            if row["stamp"]>records.get(row["id"],{}).get("stamp",""):
                records[row["id"]]=row
        return reply({})
    if u.path=="/rest/v1/pl_records":
        assert owner in req.url
        return reply([{"body":row} for row in records.values()])
    errors.append(u.path)
    route.abort()

def click(p,label):
    p.get_by_role("button",name=label,exact=True).first.click()

def wait(p,label):
    p.get_by_text(label,exact=True).first.wait_for()

def profile(browser):
    ctx=browser.new_context(service_workers="block")
    ctx.route("**/*",handle)
    p=ctx.new_page()
    p.set_default_timeout(6500)
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto("https://estudo.invalid/")
    click(p,"Configurações")
    p.get_by_label("E-mail").fill(user["email"])
    p.get_by_label("Senha").fill("test-only-001")
    click(p,"Entrar")
    wait(p,"Sincronizado")
    return p

with sync_playwright() as pw:
    chrome=Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    browser=pw.chromium.launch(executable_path=str(chrome) if chrome.exists() else None)
    try:
        a=profile(browser)
        a.get_by_role("button",name="Criar meu concurso").click()
        a.get_by_label("Nome do concurso").fill("Exemplo")
        a.get_by_label("Disciplinas e conteúdos").fill("# Redes\nModelo OSI")
        click(a,"Salvar edital")
        wait(a,"Estudar")
        wait(a,"Sincronizado")
        assert len(records)==3
        b=profile(browser)
        wait(b,"Exemplo")
        offline.add(b)
        b.context.set_offline(True)
        click(b,"Plano")
        click(b,"Estudar")
        click(b,"Registrar sem cronômetro")
        b.get_by_label("Questões").first.fill("10")
        b.get_by_label("Acertos").first.fill("8")
        b.get_by_label("Concluí este conteúdo").check()
        click(b,"Salvar sessão")
        wait(b,"Offline")
        assert len(records)==3
        offline.remove(b)
        b.context.set_offline(False)
        wait(b,"Sincronizado")
        assert len(records)==4
        a.reload()
        wait(a,"Sincronizado")
        click(a,"Progresso")
        click(a,"Questões")
        wait(a,"8 acertos · 2 erros")
        wait(a,"1 de 1 tópicos concluídos")
        assert not errors,errors
        print("Dois perfis em servidor simulado, login, envio offline e leitura sincronizada OK")
    finally:
        print("Erros",errors)
        for page in [p for ctx in browser.contexts for p in ctx.pages]:
            if errors:
                print(page.locator("body").inner_text()[:450])
        browser.close()
