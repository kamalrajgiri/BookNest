import { GoogleLogin } from '@react-oauth/google';

interface GoogleSignInButtonProps {
  onCredential: (credential: string) => void;
}

function GoogleSignInButton({
  onCredential,
}: GoogleSignInButtonProps) {
  return (
    <div>
      <GoogleLogin
        onSuccess={(response) => {
          if (response.credential) {
            onCredential(response.credential);
          }
        }}
        onError={() => {
          console.error('Google sign-in was unsuccessful.');
        }}
        theme="outline"
        size="large"
        text="continue_with"
        shape="rectangular"
        width="300"
      />
    </div>
  );
}

export default GoogleSignInButton;