"""Manage this repository's Pages deployment with existing Git credentials.

Credentials stay in process memory and are never logged or written to files.
No credentials or permissions are created by this helper.
"""

import argparse
import os
import subprocess

import requests

REPO = 'yao02201/NCU-GYM-Real-Time-Monitor'
API = f'https://api.github.com/repos/{REPO}'


def session():
    env = {**os.environ, 'GIT_TERMINAL_PROMPT': '0', 'GCM_INTERACTIVE': 'Never'}
    credential = subprocess.run(['git', 'credential', 'fill'], input=f'protocol=https\nhost=github.com\npath={REPO}.git\n\n', text=True, capture_output=True, env=env, timeout=30)
    values = dict(line.split('=', 1) for line in credential.stdout.splitlines() if '=' in line)
    if not values.get('password'):
        raise RuntimeError('Existing GitHub credential unavailable. No credentials were printed or changed.')
    client = requests.Session()
    client.headers.update({'Authorization': f"Bearer {values['password']}", 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'})
    return client


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['enable', 'status', 'dispatch'])
    args = parser.parse_args()
    client = session()
    if args.action == 'enable':
        response = client.get(f'{API}/pages', timeout=25)
        if response.status_code == 404:
            response = client.post(f'{API}/pages', json={'build_type': 'workflow'}, timeout=25)
        elif response.ok and response.json().get('build_type') != 'workflow':
            raise RuntimeError('Existing Pages uses a different publishing source; review before changing it.')
        print('Pages:', response.status_code)
        if response.ok:
            print(response.json().get('html_url'))
        else:
            print(response.json().get('message', 'Request failed'))
            raise SystemExit(1)
    elif args.action == 'dispatch':
        response = client.post(f'{API}/actions/workflows/gym-pages.yml/dispatches', json={'ref': 'main'}, timeout=25)
        print('Workflow dispatch:', response.status_code)
        if not response.ok:
            print(response.json().get('message', 'Request failed'))
            raise SystemExit(1)
    else:
        response = client.get(f'{API}/actions/workflows/gym-pages.yml/runs', params={'per_page': 3, 'branch': 'main'}, timeout=25)
        response.raise_for_status()
        for run in response.json()['workflow_runs']:
            print(run['id'], run['status'], run['conclusion'], run['head_sha'][:8], run['html_url'])
        response = client.get(f'{API}/pages', timeout=25)
        if response.ok:
            info = response.json()
            print('Pages:', info.get('status'), info.get('html_url'))


if __name__ == '__main__':
    main()
