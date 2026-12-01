"""Check reset-link validation against Better Auth redirects."""
import os
import sys
from pathlib import Path
os.environ.setdefault('DATABASE_URL','sqlite://')
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import httpx
import pytest
from fastapi.testclient import TestClient
import main
from routers import profiles

@pytest.mark.parametrize('location,status',[
    ('http://localhost:5174/?screen=reset-password&token=test-token',200),
    ('http://localhost:5174/?screen=reset-password&error=INVALID_TOKEN',400),
    ('http://localhost:5174/?token=other',400),
    ('https://other.example/?token=test-token',400),
    ('',400),
])
def test_validate_provider_redirect(monkeypatch,location,status):
    monkeypatch.setenv('FRONTEND_ORIGIN','http://localhost:5174')
    monkeypatch.delenv('FRONTEND_RESET_URL',raising=False)
    monkeypatch.setattr(profiles.database,'BASE_AUTH_URL','https://auth.example/auth')
    class Client:
        def __init__(self,**kwargs):
            if 'follow_redirects' in kwargs: assert kwargs['follow_redirects'] is False
        async def __aenter__(self): return self
        async def __aexit__(self,*args): pass
        async def get(self,url):
            assert '/reset-password/test-token?callbackURL=' in url
            return httpx.Response(302,headers={'location':location})
    monkeypatch.setattr(profiles.httpx,'AsyncClient',Client)
    with TestClient(main.app) as client:
        response=client.get('/api/profiles/password/reset/validate?token=test-token')
        assert response.status_code==status
        if status==200: assert response.headers['cache-control']=='no-store'

def test_hosted_reset_url(monkeypatch):
    monkeypatch.setenv('FRONTEND_RESET_URL','https://example.com/NutriGator/?screen=reset-password')
    assert profiles.password_reset_callback()=='https://example.com/NutriGator/?screen=reset-password'
